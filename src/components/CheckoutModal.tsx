import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Mail,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Store,
  Truck,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  buildOrderWhatsAppHref,
  DEFAULT_MFS_NUMBER,
  DEFAULT_WHATSAPP_NUMBER,
  DELIVERY_ZONE_LABELS,
  getDeliveryChargeForZone,
  MFS_ACCOUNT_TYPE_LABELS,
  ORDER_NOTIFICATION_EMAIL,
} from '../data/starterCatalog';
import {
  db,
  handleFirestoreError,
  OperationType,
  uploadPaymentProofImage,
} from '../firebase';
import {
  CartItem,
  DeliveryZone,
  Order,
  OrderItem,
  OrderType,
  PaymentChannel,
  PaymentMethod,
  PaymentTiming,
  ShopSettings,
  UserProfile,
} from '../types';

function generateParcelOtp(): string {
  const arr = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

interface CheckoutModalProps {
  isOpen: boolean;
  items: CartItem[];
  settings: ShopSettings;
  userId?: string;
  userProfile?: UserProfile | null;
  isGuest?: boolean;
  onClose: () => void;
  onOrderCompleted: (order: Order) => void;
}

const HOME_ZONES: DeliveryZone[] = ['dimla_nilphamari', 'inside_dhaka', 'outside_dhaka'];

export function CheckoutModal({
  isOpen,
  items,
  settings,
  userId,
  userProfile,
  isGuest = false,
  onClose,
  onOrderCompleted,
}: CheckoutModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [orderType, setOrderType] = useState<OrderType>('home_delivery');
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone>('dimla_nilphamari');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  // Step 2 payment states
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod_advance');
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>('bkash');
  const [paymentTiming, setPaymentTiming] = useState<PaymentTiming>('paid_now');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [uploadingShot, setUploadingShot] = useState(false);
  const [copiedMfs, setCopiedMfs] = useState(false);
  const [autoGatewayReady, setAutoGatewayReady] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [copiedOtp, setCopiedOtp] = useState(false);
  const [bgEmailState, setBgEmailState] = useState<'idle' | 'sending' | 'sent' | 'manual'>('idle');

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/payments/gateway-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { autoVerificationAvailable?: boolean } | null) => {
        setAutoGatewayReady(Boolean(data?.autoVerificationAvailable));
      })
      .catch(() => setAutoGatewayReady(false));
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && userProfile && !confirmedOrder) {
      setCustomerName((prev) => prev || userProfile.fullName || '');
      setPhone((prev) => prev || userProfile.phone || '');
      setAddress((prev) => prev || userProfile.address || '');
      if (userProfile.defaultDeliveryZone) {
        if (userProfile.defaultDeliveryZone === 'pickup') {
          setOrderType('pickup');
          setDeliveryZone('pickup');
        } else {
          setOrderType('home_delivery');
          setDeliveryZone(userProfile.defaultDeliveryZone);
        }
      }
    }
  }, [isOpen, userProfile, confirmedOrder]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  });

  if (!isOpen) return null;

  const activeZone: DeliveryZone = orderType === 'pickup' ? 'pickup' : deliveryZone;
  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const deliveryCharge = getDeliveryChargeForZone(activeZone, settings);
  const totalPrice = subtotal + deliveryCharge;
  const payableNow = paymentMethod === 'online_full' ? totalPrice : deliveryCharge;
  const dueOnDelivery = Math.max(0, totalPrice - payableNow);

  const mfsNumber =
    paymentChannel === 'nagad'
      ? settings.nagadNumber || DEFAULT_MFS_NUMBER
      : settings.bkashNumber || DEFAULT_MFS_NUMBER;
  const mfsAccountLabel =
    MFS_ACCOUNT_TYPE_LABELS[settings.mfsAccountType || 'personal'];
  const waNumber = settings.whatsappNumber || DEFAULT_WHATSAPP_NUMBER;

  const handleClose = () => {
    setConfirmedOrder(null);
    setErrorMsg(null);
    setStep(1);
    setScreenshotUrl('');
    setTrxId('');
    setSenderNumber('');
    onClose();
  };

  const handleCopyMfs = async () => {
    try {
      await navigator.clipboard.writeText(mfsNumber);
      setCopiedMfs(true);
      window.setTimeout(() => setCopiedMfs(false), 2000);
    } catch {
      setCopiedMfs(false);
    }
  };

  const handleCopyOtp = async (otp: string) => {
    try {
      await navigator.clipboard.writeText(otp);
      setCopiedOtp(true);
      window.setTimeout(() => setCopiedOtp(false), 2000);
    } catch {
      setCopiedOtp(false);
    }
  };

  const handleScreenshotUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingShot(true);
    setErrorMsg(null);
    try {
      const url = await uploadPaymentProofImage(file);
      setScreenshotUrl(url);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'স্ক্রিনশট আপলোড করা যায়নি।'
      );
    } finally {
      setUploadingShot(false);
    }
  };

  const validateStep1 = (): boolean => {
    const cleanName = customerName.trim();
    const cleanPhone = phone.trim();
    const cleanLocation =
      orderType === 'pickup' && !location.trim()
        ? 'শপ পিকআপ'
        : location.trim();
    const cleanAddress =
      orderType === 'pickup' ? settings.pickupAddress : address.trim();

    if (cleanName.length < 2) {
      setErrorMsg('অনুগ্রহ করে আপনার সম্পূর্ণ নাম লিখুন।');
      return false;
    }
    if (cleanPhone.length < 6) {
      setErrorMsg('অনুগ্রহ করে একটি সঠিক মোবাইল নম্বর দিন।');
      return false;
    }
    if (
      orderType === 'home_delivery' &&
      (cleanLocation.length < 2 || cleanAddress.length < 3)
    ) {
      setErrorMsg('হোম ডেলিভারির জন্য এলাকা ও সম্পূর্ণ ঠিকানা লিখুন।');
      return false;
    }
    setErrorMsg(null);
    return true;
  };

  const handleGoToPaymentStep = () => {
    if (validateStep1()) {
      setStep(2);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;

    if (step === 1) {
      handleGoToPaymentStep();
      return;
    }
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    const requiresProofNow = payableNow > 0 && paymentTiming === 'paid_now';
    const cleanSender = senderNumber.trim();
    const cleanTrx = trxId.trim();

    if (requiresProofNow) {
      if (cleanSender.length < 6) {
        setErrorMsg('যে bKash/Nagad নম্বর থেকে টাকা পাঠিয়েছেন সেটি লিখুন।');
        return;
      }
      if (cleanTrx.length < 4) {
        setErrorMsg('অনুগ্রহ করে সঠিক Transaction ID (TrxID) লিখুন।');
        return;
      }
      if (!screenshotUrl) {
        setErrorMsg(
          'অনুগ্রহ করে পেমেন্টের স্ক্রিনশট আপলোড করুন অথবা "পরে WhatsApp-এ পাঠাবো" অপশন নির্বাচন করুন।'
        );
        return;
      }
    }

    const cleanName = customerName.trim();
    const cleanPhone = phone.trim();
    const cleanLocation =
      orderType === 'pickup' && !location.trim()
        ? 'শপ পিকআপ'
        : location.trim();
    const cleanAddress =
      orderType === 'pickup' ? settings.pickupAddress : address.trim();

    setSubmitting(true);
    setErrorMsg(null);

    const orderNumber = `FBD-${Date.now().toString().slice(-6)}`;
    const parcelOtp = generateParcelOtp();
    const orderItems: OrderItem[] = items.map((item) => ({
      productId: item.product.id,
      name: item.product.name,
      image: item.product.images[0] || '',
      colorName: item.selectedColor.name,
      colorHex: item.selectedColor.hex,
      quantity: item.quantity,
      price: item.product.price,
    }));

    const finalPaymentStatus =
      payableNow === 0
        ? ('pending' as const)
        : paymentTiming === 'paid_now'
          ? ('submitted' as const)
          : ('pending' as const);

    const path = 'orders';
    try {
      const orderPayload = {
        ...(userId ? { userId } : {}),
        orderNumber,
        orderType,
        deliveryZone: activeZone,
        customerName: cleanName.slice(0, 80),
        phone: cleanPhone.slice(0, 25),
        location: cleanLocation.slice(0, 120),
        address: cleanAddress.slice(0, 400),
        items: orderItems,
        subtotal,
        deliveryCharge,
        totalPrice,
        status: 'pending' as const,
        paymentMethod,
        paymentChannel,
        paymentTiming,
        payableNow,
        dueOnDelivery,
        paymentStatus: finalPaymentStatus,
        ...(requiresProofNow
          ? {
              paymentSenderNumber: cleanSender.slice(0, 25),
              paymentTrxId: cleanTrx.slice(0, 60),
              paymentScreenshotUrl: screenshotUrl.slice(0, 1200),
            }
          : {}),
        paymentGatewayProvider: 'manual_mfs',
        parcelOtp,
        otpVerified: false,
        notes: notes.trim().slice(0, 400),
        emailSent: false,
        createdAt: serverTimestamp(),
      };

      const docRef = await addDoc(collection(db, path), orderPayload);
      const completed: Order = {
        id: docRef.id,
        ...orderPayload,
        createdAt: new Date().toISOString(),
      };
      setConfirmedOrder(completed);
      setCopiedOtp(false);
      setBgEmailState('sending');
      onOrderCompleted(completed);

      // Background email notification with OTP & payment details
      void fetch('/api/orders/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber,
          orderType,
          deliveryZone: activeZone,
          customerName: cleanName,
          phone: cleanPhone,
          location: cleanLocation,
          address: cleanAddress,
          pickupAddress: settings.pickupAddress,
          items: orderItems,
          subtotal,
          deliveryCharge,
          totalPrice,
          paymentMethod,
          paymentChannel,
          paymentTiming,
          payableNow,
          dueOnDelivery,
          paymentStatus: finalPaymentStatus,
          paymentSenderNumber: requiresProofNow ? cleanSender : '',
          paymentTrxId: requiresProofNow ? cleanTrx : '',
          paymentScreenshotUrl: requiresProofNow ? screenshotUrl : '',
          parcelOtp,
          isGuest: !userId || isGuest,
          notes: notes.trim(),
        }),
      })
        .then(async (notifyRes) => {
          if (notifyRes.ok) {
            const notifyJson = (await notifyRes.json()) as { sent?: boolean };
            setBgEmailState(notifyJson.sent ? 'sent' : 'manual');
            if (notifyJson.sent) {
              setConfirmedOrder((prev) =>
                prev && prev.id === completed.id ? { ...prev, emailSent: true } : prev
              );
            }
          } else {
            setBgEmailState('manual');
          }
        })
        .catch(() => {
          setBgEmailState('manual');
        });
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, path);
      } catch {
        setErrorMsg('অর্ডার জমা দিতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const buildMailtoHref = (order: Order) => {
    const otpText = order.parcelOtp ? ` [OTP: ${order.parcelOtp}]` : '';
    const subject = encodeURIComponent(
      `FeshoraBD অর্ডার ${order.orderNumber}${otpText} — ${order.customerName}`
    );
    const lines = [
      `অর্ডার নম্বর: ${order.orderNumber}`,
      ...(order.parcelOtp ? [`পার্সেল যাচাই OTP: ${order.parcelOtp}`] : []),
      `ডেলিভারি জোন: ${
        order.deliveryZone ? DELIVERY_ZONE_LABELS[order.deliveryZone] : order.location
      }`,
      `নাম: ${order.customerName}${order.userId ? '' : ' (গেস্ট অর্ডার)'}`,
      `মোবাইল: ${order.phone}`,
      `ঠিকানা: ${order.location} — ${order.address}`,
      `পেমেন্ট ধরন: ${
        order.paymentMethod === 'online_full'
          ? 'সম্পূর্ণ অনলাইন পেমেন্ট'
          : 'ক্যাশ অন ডেলিভারি (অগ্রিম ডেলিভারি চার্জ)'
      }`,
      `এখন পরিশোধযোগ্য: ৳ ${order.payableNow ?? 0} | ডেলিভারির সময় বাকি: ৳ ${
        order.dueOnDelivery ?? 0
      }`,
      ...(order.paymentTrxId ? [`TrxID: ${order.paymentTrxId}`] : []),
      ...(order.paymentSenderNumber ? [`প্রেরক নম্বর: ${order.paymentSenderNumber}`] : []),
      '',
      'পণ্যসমূহ:',
      ...order.items.map(
        (i) =>
          `- ${i.name} (রঙ: ${i.colorName}, পরিমাণ: ${i.quantity}, মূল্য: ৳ ${
            i.price * i.quantity
          })`
      ),
      '',
      `সর্বমোট মূল্য: ৳ ${order.totalPrice}`,
    ];
    return `mailto:${ORDER_NOTIFICATION_EMAIL}?subject=${subject}&body=${encodeURIComponent(
      lines.join('\n')
    )}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="অর্ডার ও পেমেন্ট ফর্ম"
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto border border-[#EAECEF] shadow-xl">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm px-6 py-4 border-b border-[#EAECEF] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#111111]">
              {confirmedOrder
                ? 'অর্ডার জমা হয়েছে'
                : step === 1
                  ? 'ধাপ ১/২: ডেলিভারি তথ্য'
                  : 'ধাপ ২/২: পেমেন্ট ও যাচাই'}
            </h2>
            {!confirmedOrder && (
              <p className="text-xs text-[#52525B]">
                {step === 1
                  ? 'আপনার নাম, মোবাইল নম্বর ও ডেলিভারি জোন নির্বাচন করুন'
                  : 'পেমেন্ট পদ্ধতি বেছে নিয়ে TrxID/স্ক্রিনশট দিন বা WhatsApp-এ পাঠান'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="বন্ধ করুন"
            className="p-2 rounded-lg text-[#52525B] hover:text-[#111111] hover:bg-[#F8F8FA] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmedOrder ? (
          <div className="p-6 space-y-5">
            <div className="flex items-start gap-3 p-4 rounded-xl bg-[#FDF2F7] border border-[#E5006D]/20">
              {confirmedOrder.paymentStatus === 'submitted' ? (
                <ShieldCheck className="w-6 h-6 text-[#E5006D] shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold text-[#111111]">
                  {confirmedOrder.paymentStatus === 'submitted'
                    ? 'পেমেন্ট প্রমাণ জমা হয়েছে — অ্যাডমিন যাচাইয়ের পর কনফার্ম হবে'
                    : confirmedOrder.payableNow === 0
                      ? 'পিকআপ বুকিং গ্রহণ করা হয়েছে'
                      : 'অর্ডার সেভ হয়েছে — পেমেন্ট অপেক্ষমান'}
                </h3>
                <p className="text-xs text-[#52525B]">
                  অর্ডার নম্বর:{' '}
                  <strong className="text-[#111111] tabular-nums">
                    {confirmedOrder.orderNumber}
                  </strong>{' '}
                  ·{' '}
                  {bgEmailState === 'sent'
                    ? `${ORDER_NOTIFICATION_EMAIL}-এ পাঠানো হয়েছে।`
                    : bgEmailState === 'sending'
                      ? 'অ্যাডমিন প্যানেলে তাৎক্ষণিক যুক্ত হয়েছে...'
                      : 'অ্যাডমিন প্যানেলে সংরক্ষিত হয়েছে।'}
                </p>
              </div>
            </div>

            {confirmedOrder.payableNow !== undefined && confirmedOrder.payableNow > 0 && (
              <div className="p-4 rounded-xl border border-[#EAECEF] bg-[#F8F8FA] space-y-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#111111]">
                    {confirmedOrder.paymentMethod === 'online_full'
                      ? 'সম্পূর্ণ অনলাইন পেমেন্ট'
                      : 'ক্যাশ অন ডেলিভারি (অগ্রিম ডেলিভারি চার্জ)'}
                  </span>
                  <span className="text-xs font-semibold text-[#E5006D]">
                    {confirmedOrder.paymentStatus === 'submitted'
                      ? 'যাচাই বাকি (TrxID জমা)'
                      : 'পেমেন্ট অপেক্ষমান'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B]">
                  <span className="tabular-nums">
                    এখন পরিশোধযোগ্য:{' '}
                    <strong className="text-[#111111]">
                      ৳ {confirmedOrder.payableNow.toLocaleString('bn-BD')}
                    </strong>
                  </span>
                  <span className="tabular-nums">
                    ডেলিভারির সময় বাকি:{' '}
                    <strong className="text-[#111111]">
                      ৳ {(confirmedOrder.dueOnDelivery ?? 0).toLocaleString('bn-BD')}
                    </strong>
                  </span>
                </div>
                {confirmedOrder.paymentTrxId && (
                  <p className="text-xs text-[#52525B]">
                    TrxID:{' '}
                    <strong className="text-[#111111] tabular-nums">
                      {confirmedOrder.paymentTrxId}
                    </strong>{' '}
                    · প্রেরক নম্বর:{' '}
                    <strong className="text-[#111111] tabular-nums">
                      {confirmedOrder.paymentSenderNumber}
                    </strong>
                  </p>
                )}
                {confirmedOrder.paymentScreenshotUrl && (
                  <img
                    src={confirmedOrder.paymentScreenshotUrl}
                    alt="পেমেন্ট স্ক্রিনশট"
                    referrerPolicy="no-referrer"
                    className="w-32 h-32 object-cover rounded-lg border border-[#EAECEF]"
                  />
                )}
                <a
                  href={buildOrderWhatsAppHref(settings, confirmedOrder)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 text-xs font-semibold bg-[#16A34A] text-white rounded-lg hover:bg-[#15803D] transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp ({waNumber})-এ পেমেন্ট / তথ্য পাঠান</span>
                </a>
              </div>
            )}

            {confirmedOrder.parcelOtp && (
              <div className="p-4 rounded-xl border-2 border-dashed border-[#E5006D]/40 bg-[#FDF2F7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <KeyRound className="w-6 h-6 text-[#E5006D] shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-[#52525B]">
                      পার্সেল যাচাই OTP কোড
                    </p>
                    <p className="text-2xl font-bold tracking-[0.26em] text-[#E5006D] tabular-nums">
                      {confirmedOrder.parcelOtp}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyOtp(confirmedOrder.parcelOtp!)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#E5006D]/30 text-[#E5006D] rounded-lg hover:bg-[#E5006D] hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedOtp ? 'কপি হয়েছে' : 'OTP কপি'}</span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAECEF]">
              {!confirmedOrder.emailSent && (
                <a
                  href={buildMailtoHref(confirmedOrder)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border border-[#EAECEF] text-[#111111] rounded-lg hover:bg-[#F8F8FA]"
                >
                  <Mail className="w-4 h-4 text-[#E5006D]" />
                  <span>ইমেইলে পাঠান</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleClose}
                className="ml-auto px-6 py-2.5 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-[#E5006D] transition-colors cursor-pointer"
              >
                কেনাকাটা চালিয়ে যান
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {/* Step Progress Indicator */}
            <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setStep(1)}
                className={`py-2 px-3 rounded-lg text-center transition-colors cursor-pointer ${
                  step === 1
                    ? 'bg-[#111111] text-white'
                    : 'bg-[#F8F8FA] text-[#52525B] hover:text-[#111111]'
                }`}
              >
                ১. ডেলিভারি তথ্য
              </button>
              <button
                type="button"
                onClick={handleGoToPaymentStep}
                className={`py-2 px-3 rounded-lg text-center transition-colors cursor-pointer ${
                  step === 2
                    ? 'bg-[#E5006D] text-white'
                    : 'bg-[#F8F8FA] text-[#52525B] hover:text-[#111111]'
                }`}
              >
                ২. পেমেন্ট পদ্ধতি
              </button>
            </div>

            {step === 1 ? (
              <div className="space-y-5">
                {/* Item Summary */}
                <div className="bg-[#F8F8FA] border border-[#EAECEF] rounded-xl p-3.5 space-y-2">
                  {items.map((item) => (
                    <div
                      key={`${item.product.id}-${item.selectedColor.name}`}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-md overflow-hidden bg-white border border-[#EAECEF] shrink-0">
                          {item.product.images[0] && (
                            <img
                              src={item.product.images[0]}
                              alt={item.product.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-[#111111] truncate text-xs sm:text-sm">
                            {item.product.name}
                          </p>
                          <p className="text-[11px] text-[#52525B]">
                            {item.selectedColor.name} · ×{item.quantity.toLocaleString('bn-BD')}
                          </p>
                        </div>
                      </div>
                      <span className="font-semibold text-[#111111] tabular-nums text-xs sm:text-sm shrink-0">
                        ৳ {(item.product.price * item.quantity).toLocaleString('bn-BD')}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Order Type */}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderType('home_delivery');
                      if (deliveryZone === 'pickup') setDeliveryZone('dimla_nilphamari');
                    }}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      orderType === 'home_delivery'
                        ? 'border-[#E5006D] bg-[#FDF2F7]'
                        : 'border-[#EAECEF] bg-white hover:bg-[#F8F8FA]'
                    }`}
                  >
                    <Truck className="w-4 h-4 text-[#E5006D] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs sm:text-sm font-semibold text-[#111111]">
                        হোম ডেলিভারি
                      </p>
                      <p className="text-[11px] text-[#52525B]">ঠিকানায় পৌঁছে যাবে</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOrderType('pickup')}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      orderType === 'pickup'
                        ? 'border-[#E5006D] bg-[#FDF2F7]'
                        : 'border-[#EAECEF] bg-white hover:bg-[#F8F8FA]'
                    }`}
                  >
                    <Store className="w-4 h-4 text-[#E5006D] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs sm:text-sm font-semibold text-[#111111]">
                        শপ পিকআপ
                      </p>
                      <p className="text-[11px] text-[#52525B]">দোকান থেকে সংগ্রহ (৳ ০)</p>
                    </div>
                  </button>
                </div>

                {orderType === 'pickup' ? (
                  <div className="p-3.5 rounded-xl border border-[#EAECEF] bg-[#F8F8FA] flex items-start gap-2.5 text-xs">
                    <MapPin className="w-4 h-4 text-[#E5006D] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#111111]">পিকআপ ঠিকানা</p>
                      <p className="text-[#52525B] mt-0.5">{settings.pickupAddress}</p>
                      <p className="text-[#52525B] mt-0.5">{settings.pickupHours}</p>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-[#111111] mb-1.5">
                      ডেলিভারি জোন নির্বাচন করুন (অটোমেটিক চার্জ)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {HOME_ZONES.map((z) => {
                        const charge = getDeliveryChargeForZone(z, settings);
                        const selected = deliveryZone === z;
                        return (
                          <button
                            key={z}
                            type="button"
                            onClick={() => setDeliveryZone(z)}
                            className={`py-2.5 px-3 rounded-xl border text-left transition-colors cursor-pointer ${
                              selected
                                ? 'border-[#111111] bg-[#111111] text-white'
                                : 'border-[#EAECEF] bg-white text-[#111111] hover:border-[#111111]'
                            }`}
                          >
                            <p className="text-xs font-semibold">{DELIVERY_ZONE_LABELS[z]}</p>
                            <p
                              className={`text-[11px] tabular-nums mt-0.5 ${
                                selected ? 'text-white/80' : 'text-[#52525B]'
                              }`}
                            >
                              চার্জ: ৳ {charge.toLocaleString('bn-BD')}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#111111] mb-1">
                      আপনার নাম *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="সম্পূর্ণ নাম লিখুন"
                      className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#111111] mb-1">
                      মোবাইল নম্বর *
                    </label>
                    <input
                      type="tel"
                      required
                      minLength={6}
                      maxLength={25}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#111111] mb-1">
                    {orderType === 'pickup' ? 'বর্তমান এলাকা *' : 'এলাকা / থানা / জেলা *'}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="যেমন: ডিমলা, নীলফামারী / ধানমন্ডি, ঢাকা"
                    className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                  />
                </div>

                {orderType === 'home_delivery' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#111111] mb-1">
                      সম্পূর্ণ ঠিকানা *
                    </label>
                    <textarea
                      required
                      minLength={3}
                      maxLength={400}
                      rows={2}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="বাড়ি নং, রোড, গ্রাম বা বাজারের নাম..."
                      className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#111111] mb-1">
                    বিশেষ নির্দেশনা (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    maxLength={400}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="যেমন: ডেলিভারির আগে কল দেবেন"
                    className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                  />
                </div>
              </div>
            ) : (
              /* STEP 2: Payment Selection & Verification Proof */
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#111111] mb-2">
                    পেমেন্ট পদ্ধতি নির্বাচন করুন *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cod_advance')}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        paymentMethod === 'cod_advance'
                          ? 'border-[#E5006D] bg-[#FDF2F7]'
                          : 'border-[#EAECEF] bg-white hover:bg-[#F8F8FA]'
                      }`}
                    >
                      <p className="text-sm font-semibold text-[#111111]">
                        {orderType === 'pickup'
                          ? 'পিকআপের সময় পরিশোধ'
                          : 'ক্যাশ অন ডেলিভারি'}
                      </p>
                      <p className="text-xs text-[#52525B] mt-0.5 tabular-nums">
                        {orderType === 'pickup'
                          ? 'এখন পরিশোধযোগ্য: ৳ ০'
                          : `অগ্রিম ডেলিভারি চার্জ: ৳ ${deliveryCharge.toLocaleString('bn-BD')}`}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('online_full')}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        paymentMethod === 'online_full'
                          ? 'border-[#E5006D] bg-[#FDF2F7]'
                          : 'border-[#EAECEF] bg-white hover:bg-[#F8F8FA]'
                      }`}
                    >
                      <p className="text-sm font-semibold text-[#111111]">
                        সম্পূর্ণ অনলাইন পেমেন্ট
                      </p>
                      <p className="text-xs text-[#52525B] mt-0.5 tabular-nums">
                        এখন পরিশোধযোগ্য: ৳ {totalPrice.toLocaleString('bn-BD')}
                      </p>
                    </button>
                  </div>
                </div>

                {payableNow > 0 && (
                  <div className="space-y-4">
                    {/* Channel Selection: bKash / Nagad */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPaymentChannel('bkash')}
                        className={`py-2.5 px-3 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                          paymentChannel === 'bkash'
                            ? 'bg-[#D12053] text-white border-[#D12053]'
                            : 'bg-white text-[#111111] border-[#EAECEF] hover:border-[#D12053]'
                        }`}
                      >
                        bKash
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentChannel('nagad')}
                        className={`py-2.5 px-3 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                          paymentChannel === 'nagad'
                            ? 'bg-[#F6821F] text-white border-[#F6821F]'
                            : 'bg-white text-[#111111] border-[#EAECEF] hover:border-[#F6821F]'
                        }`}
                      >
                        Nagad
                      </button>
                    </div>

                    {/* Send Money Instruction Card */}
                    <div className="p-4 rounded-xl bg-[#F8F8FA] border border-[#EAECEF] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs text-[#52525B]">
                            {paymentChannel === 'nagad' ? 'Nagad' : 'bKash'} {mfsAccountLabel}
                          </p>
                          <p className="text-lg font-bold text-[#111111] tracking-wide tabular-nums">
                            {mfsNumber}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyMfs()}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#EAECEF] text-[#111111] rounded-lg hover:border-[#E5006D] hover:text-[#E5006D] cursor-pointer"
                        >
                          {copiedMfs ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>কপি হয়েছে</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>নম্বর কপি</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-xs text-[#52525B] tabular-nums">
                        এই নম্বরে{' '}
                        <strong className="text-[#E5006D]">
                          ৳ {payableNow.toLocaleString('bn-BD')}
                        </strong>{' '}
                        Send Money করে নিচে TrxID ও স্ক্রিনশট জমা দিন।{' '}
                        {!autoGatewayReady &&
                          'অ্যাডমিন যাচাই করার পর অর্ডার কনফার্ম হবে (অটো API সংযুক্ত হলে স্বয়ংক্রিয় যাচাই চালু হবে)।'}
                      </p>
                    </div>

                    {/* Payment Timing Toggle */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPaymentTiming('paid_now')}
                        className={`py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          paymentTiming === 'paid_now'
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-white text-[#52525B] border-[#EAECEF]'
                        }`}
                      >
                        এখনই TrxID ও স্ক্রিনশট দিন
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentTiming('pay_later_whatsapp')}
                        className={`py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          paymentTiming === 'pay_later_whatsapp'
                            ? 'bg-[#16A34A] text-white border-[#16A34A]'
                            : 'bg-white text-[#52525B] border-[#EAECEF]'
                        }`}
                      >
                        পরে WhatsApp-এ পাঠাবো
                      </button>
                    </div>

                    {paymentTiming === 'paid_now' ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-[#111111] mb-1">
                              প্রেরক bKash/Nagad নম্বর *
                            </label>
                            <input
                              type="tel"
                              required
                              minLength={6}
                              maxLength={25}
                              value={senderNumber}
                              onChange={(e) => setSenderNumber(e.target.value)}
                              placeholder="01XXXXXXXXX"
                              className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D] tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[#111111] mb-1">
                              Transaction ID (TrxID) *
                            </label>
                            <input
                              type="text"
                              required
                              minLength={4}
                              maxLength={60}
                              value={trxId}
                              onChange={(e) => setTrxId(e.target.value)}
                              placeholder="যেমন: 9K4X7A12BC"
                              className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D] uppercase tabular-nums"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#111111] mb-1.5">
                            পেমেন্ট স্ক্রিনশট আপলোড করুন *
                          </label>
                          {screenshotUrl ? (
                            <div className="flex items-center gap-3 p-2.5 rounded-xl border border-[#EAECEF] bg-[#F8F8FA]">
                              <img
                                src={screenshotUrl}
                                alt="আপলোডকৃত পেমেন্ট স্ক্রিনশট"
                                referrerPolicy="no-referrer"
                                className="w-16 h-16 rounded-lg object-cover border border-[#EAECEF]"
                              />
                              <div className="flex-1 text-xs">
                                <p className="font-semibold text-emerald-700">
                                  স্ক্রিনশট সফলভাবে যুক্ত হয়েছে
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setScreenshotUrl('')}
                                  className="text-red-600 hover:underline mt-1 cursor-pointer"
                                >
                                  পরিবর্তন করুন
                                </button>
                              </div>
                            </div>
                          ) : (
                            <label className="flex flex-col items-center justify-center gap-1.5 p-5 rounded-xl border border-dashed border-[#EAECEF] hover:border-[#E5006D] bg-[#F8F8FA] cursor-pointer transition-colors text-center">
                              <Upload className="w-5 h-5 text-[#E5006D]" />
                              <span className="text-xs font-semibold text-[#111111]">
                                {uploadingShot
                                  ? 'আপলোড হচ্ছে...'
                                  : 'স্ক্রিনশট ছবি নির্বাচন করুন (JPG/PNG/WEBP)'}
                              </span>
                              <span className="text-[11px] text-[#52525B]">
                                সর্বোচ্চ আকার ৪ মেগাবাইট
                              </span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                disabled={uploadingShot}
                                onChange={handleScreenshotUpload}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                        <p className="font-semibold flex items-center gap-1.5">
                          <Wallet className="w-4 h-4 shrink-0" />
                          <span>অর্ডারটি "পেমেন্ট অপেক্ষমান" অবস্থায় থাকবে</span>
                        </p>
                        <p>
                          অর্ডার সাবমিট করার পর WhatsApp ({waNumber})-এ টাকা পাঠানোর স্ক্রিনশট ও TrxID শেয়ার করুন। অ্যাডমিন যাচাই করে অর্ডার কনফার্ম করবেন।
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <p className="text-xs font-medium text-red-600">{errorMsg}</p>
            )}

            {/* Live Totals Bar */}
            <div className="pt-3 border-t border-[#EAECEF] space-y-1.5 text-xs sm:text-sm">
              <div className="flex justify-between text-[#52525B]">
                <span>পণ্যের মূল্য</span>
                <span className="tabular-nums">৳ {subtotal.toLocaleString('bn-BD')}</span>
              </div>
              <div className="flex justify-between text-[#52525B]">
                <span>ডেলিভারি ({DELIVERY_ZONE_LABELS[activeZone]})</span>
                <span className="tabular-nums">
                  {deliveryCharge === 0
                    ? 'বিনামূল্যে'
                    : `৳ ${deliveryCharge.toLocaleString('bn-BD')}`}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#111111] pt-1.5 border-t border-[#EAECEF]">
                <span>সর্বমোট</span>
                <span className="tabular-nums">৳ {totalPrice.toLocaleString('bn-BD')}</span>
              </div>
              {step === 2 && (
                <div className="flex justify-between text-sm font-bold text-[#E5006D]">
                  <span>এখন পরিশোধযোগ্য</span>
                  <span className="tabular-nums">
                    ৳ {payableNow.toLocaleString('bn-BD')}
                    {dueOnDelivery > 0
                      ? ` (বাকি ৳ ${dueOnDelivery.toLocaleString('bn-BD')})`
                      : ''}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              {step === 2 && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setStep(1);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium border border-[#EAECEF] rounded-lg hover:bg-[#F8F8FA] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>পিছনে</span>
                </button>
              )}
              <button
                type="submit"
                disabled={submitting || uploadingShot}
                className="flex-1 py-3 text-sm font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {step === 1
                  ? 'পরবর্তী ধাপ: পেমেন্ট নির্বাচন'
                  : submitting
                    ? 'অর্ডার জমা হচ্ছে...'
                    : payableNow === 0
                      ? 'পিকআপ বুকিং কনফার্ম করুন'
                      : paymentTiming === 'paid_now'
                        ? 'পেমেন্ট প্রমাণসহ অর্ডার জমা দিন'
                        : 'পেন্ডিং অর্ডার জমা দিন'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
