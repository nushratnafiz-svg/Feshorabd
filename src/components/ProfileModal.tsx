import { User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Camera,
  Check,
  Download,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  ShieldCheck,
  Truck,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  buildOrderWhatsAppHref,
  DEFAULT_SHOP_SETTINGS,
  DELIVERY_ZONE_LABELS,
  isAdminEmail,
} from '../data/starterCatalog';
import {
  db,
  handleFirestoreError,
  OperationType,
  signOutAdmin,
  uploadAvatarImage,
  uploadPaymentProofImage,
} from '../firebase';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  DeliveryZone,
  Order,
  OrderStatus,
  PaymentChannel,
  ShopSettings,
  UserProfile,
} from '../types';

interface ProfileModalProps {
  isOpen: boolean;
  user: User;
  profile: UserProfile;
  settings?: ShopSettings;
  isAdmin: boolean;
  onClose: () => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onOpenAdmin: () => void;
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'অপেক্ষমান',
  confirmed: 'নিশ্চিতকৃত',
  delivered: 'ডেলিভারি সম্পন্ন',
  cancelled: 'বাতিল',
};

const DELIVERY_ZONES: DeliveryZone[] = [
  'dimla_nilphamari',
  'inside_dhaka',
  'outside_dhaka',
  'pickup',
];

function getTimestampMillis(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val) {
    const fn = (val as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  return 0;
}

export function ProfileModal({
  isOpen,
  user,
  profile,
  settings = DEFAULT_SHOP_SETTINGS,
  isAdmin,
  onClose,
  onProfileUpdated,
  onOpenAdmin,
}: ProfileModalProps) {
  const [activeTab, setActiveTab] = useState<'profile' | 'deliveries'>('profile');
  const [photoUrl, setPhotoUrl] = useState(profile.photoUrl || '');
  const [address, setAddress] = useState(profile.address || '');
  const [defaultZone, setDefaultZone] = useState<DeliveryZone>(
    profile.defaultDeliveryZone || 'dimla_nilphamari'
  );
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showIOSInstallTip, setShowIOSInstallTip] = useState(false);

  // Live Delivery & Payment Tracking inside User Profile
  const [orders, setOrders] = useState<Order[]>([]);
  const [submittingOrderId, setSubmittingOrderId] = useState<string | null>(null);
  const [proofChannel, setProofChannel] = useState<PaymentChannel>('bkash');
  const [proofSender, setProofSender] = useState('');
  const [proofTrxId, setProofTrxId] = useState('');
  const [proofShotUrl, setProofShotUrl] = useState('');
  const [proofUploading, setProofUploading] = useState(false);
  const [proofSaving, setProofSaving] = useState(false);
  const [deliveryMsg, setDeliveryMsg] = useState<string | null>(null);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    setPhotoUrl(profile.photoUrl || '');
    setAddress(profile.address || '');
    setDefaultZone(profile.defaultDeliveryZone || 'dimla_nilphamari');
    setNotice(null);
    setErrorMsg(null);
  }, [profile, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !user) return;
    const q = query(
      collection(db, 'orders'),
      where('userId', '==', user.uid),
      limit(25)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
          .sort(
            (a, b) =>
              getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
          );
        setOrders(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'orders');
      }
    );
    return unsub;
  }, [isOpen, user]);

  if (!isOpen) return null;

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const idToken = await user.getIdToken();
      const uploadedUrl = await uploadAvatarImage(file, idToken);
      setPhotoUrl(uploadedUrl);
      await updateDoc(doc(db, 'users', user.uid), {
        photoUrl: uploadedUrl.slice(0, 1200),
        updatedAt: serverTimestamp(),
      });
      onProfileUpdated({
        ...profile,
        photoUrl: uploadedUrl,
      });
      setNotice('প্রোফাইল ছবি সফলভাবে আপডেট হয়েছে।');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'প্রোফাইল ছবি আপলোড করা যায়নি।'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveAddress = async (e: FormEvent) => {
    e.preventDefault();
    const cleanAddress = address.trim();
    if (cleanAddress.length < 3) {
      setErrorMsg('অনুগ্রহ করে কমপক্ষে ৩ অক্ষরের সঠিক ঠিকানা লিখুন।');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        address: cleanAddress.slice(0, 400),
        defaultDeliveryZone: defaultZone,
        photoUrl: photoUrl.slice(0, 1200),
        updatedAt: serverTimestamp(),
      });
      onProfileUpdated({
        ...profile,
        address: cleanAddress,
        defaultDeliveryZone: defaultZone,
        photoUrl,
      });
      setNotice('ঠিকানা ও ডিফল্ট ডেলিভারি জোন সংরক্ষিত হয়েছে।');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setSaving(false);
    }
  };

  const handleProofShotUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProofUploading(true);
    setDeliveryMsg(null);
    try {
      const url = await uploadPaymentProofImage(file);
      setProofShotUrl(url);
    } catch (err) {
      setDeliveryMsg(
        err instanceof Error ? err.message : 'স্ক্রিনশট আপলোড করা যায়নি।'
      );
    } finally {
      setProofUploading(false);
    }
  };

  const handleSubmitOrderProof = async (order: Order) => {
    if (proofSender.trim().length < 6 || proofTrxId.trim().length < 4 || !proofShotUrl) {
      setDeliveryMsg('প্রেরক নম্বর, TrxID এবং স্ক্রিনশট — তিনটিই প্রদান করুন।');
      return;
    }
    setProofSaving(true);
    setDeliveryMsg(null);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        paymentChannel: proofChannel,
        paymentTiming: 'paid_now',
        paymentSenderNumber: proofSender.trim().slice(0, 25),
        paymentTrxId: proofTrxId.trim().slice(0, 60),
        paymentScreenshotUrl: proofShotUrl.slice(0, 1200),
        paymentStatus: 'submitted',
      });
      setSubmittingOrderId(null);
      setProofSender('');
      setProofTrxId('');
      setProofShotUrl('');
      setDeliveryMsg(`${order.orderNumber}-এর পেমেন্ট প্রমাণ জমা হয়েছে। অ্যাডমিন যাচাই করবেন।`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setProofSaving(false);
    }
  };

  const initials = (profile.fullName || 'F')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  const pendingPayCount = orders.filter(
    (o) =>
      (o.payableNow ?? 0) > 0 &&
      (o.paymentStatus === 'pending' || o.paymentStatus === 'rejected')
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="আমার প্রোফাইল ও ডেলিভারি"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full border border-[#EAECEF] shadow-xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-[#EAECEF] flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#111111]">
            আমার প্রোফাইল ও ডেলিভারি
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="p-2 rounded-lg text-[#52525B] hover:text-[#111111] hover:bg-[#F8F8FA] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Tab Switcher */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 p-1 bg-[#F8F8FA] border border-[#EAECEF] rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`py-2 rounded-lg transition-colors cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#52525B] hover:text-[#111111]'
              }`}
            >
              প্রোফাইল তথ্য
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('deliveries')}
              className={`py-2 rounded-lg transition-colors cursor-pointer ${
                activeTab === 'deliveries'
                  ? 'bg-[#E5006D] text-white'
                  : 'text-[#52525B] hover:text-[#111111]'
              }`}
            >
              আমার ডেলিভারি ({orders.length.toLocaleString('bn-BD')})
              {pendingPayCount > 0 ? ` · বাকি ${pendingPayCount}` : ''}
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {activeTab === 'profile' ? (
            <>
              {/* Profile Avatar & Upload Control */}
              <div className="flex items-center gap-4">
                <div className="relative w-20 h-20 rounded-full bg-[#FDF2F7] border-2 border-[#E5006D]/30 overflow-hidden flex items-center justify-center shrink-0">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={profile.fullName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-xl font-bold text-[#E5006D]">
                      {initials || <UserIcon className="w-8 h-8" />}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <p className="font-display text-base font-bold text-[#111111]">
                    {profile.fullName}
                  </p>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#111111] text-white rounded-lg hover:bg-[#E5006D] transition-colors cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    <span>
                      {uploadingPhoto ? 'আপলোড হচ্ছে...' : 'প্রোফাইল ছবি পরিবর্তন'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingPhoto}
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[11px] text-[#52525B]">JPG, PNG বা WEBP (সর্বোচ্চ ২ মেগাবাইট)</p>
                </div>
              </div>

              {/* Editable Address & Default Delivery Zone Form */}
              <form onSubmit={handleSaveAddress} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#111111] mb-1.5">
                    ডিফল্ট ডেলিভারি জোন (চেকআউটে অটো সিলেক্ট হবে)
                  </label>
                  <select
                    value={defaultZone}
                    onChange={(e) => setDefaultZone(e.target.value as DeliveryZone)}
                    className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg bg-white focus:outline-none focus:border-[#E5006D]"
                  >
                    {DELIVERY_ZONES.map((z) => (
                      <option key={z} value={z}>
                        {DELIVERY_ZONE_LABELS[z]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#111111] mb-1">
                    বর্তমান ঠিকানা (পরিবর্তনযোগ্য)
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-[#E5006D] absolute left-3 top-3" />
                    <textarea
                      required
                      rows={2}
                      minLength={3}
                      maxLength={400}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="আপনার ডেলিভারির ঠিকানা লিখুন..."
                      className="w-full pl-9 pr-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                    />
                  </div>
                </div>

                {notice && (
                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#FDF2F7] border border-[#E5006D]/25 text-xs font-medium text-[#111111]">
                    <Check className="w-4 h-4 text-[#E5006D] shrink-0" />
                    <span>{notice}</span>
                  </div>
                )}
                {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2.5 text-sm font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {saving ? 'সংরক্ষণ হচ্ছে...' : 'ডেলিভারি তথ্য সংরক্ষণ করুন'}
                </button>
              </form>

              {/* Locked Identity Fields */}
              <div className="pt-4 border-t border-[#EAECEF] space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#111111]">স্থায়ী অ্যাকাউন্ট তথ্য</p>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#52525B]">
                    <Lock className="w-3 h-3" />
                    <span>পরিবর্তনযোগ্য নয়</span>
                  </span>
                </div>
                <div className="flex items-center gap-2 px-3 py-2 bg-[#F8F8FA] border border-[#EAECEF] rounded-lg text-sm text-[#52525B]">
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span className="tabular-nums flex-1">{profile.phone}</span>
                  <Lock className="w-3.5 h-3.5 opacity-60" />
                </div>
                <div className="flex items-center gap-2 px-3 py-2 bg-[#F8F8FA] border border-[#EAECEF] rounded-lg text-sm text-[#52525B]">
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate flex-1">{profile.email}</span>
                  <Lock className="w-3.5 h-3.5 opacity-60" />
                </div>
              </div>

              {/* Actions Footer */}
              <div className="pt-3 border-t border-[#EAECEF] flex flex-col gap-2">
                {!isInstalled && isInstallable && (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="w-full py-2.5 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-[#E5006D] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>অ্যাপ হিসেবে ইনস্টল করুন</span>
                  </button>
                )}

                {!isInstalled && !isInstallable && isIOS && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowIOSInstallTip((v) => !v)}
                      className="w-full py-2.5 text-xs font-semibold bg-[#F8F8FA] text-[#111111] border border-[#EAECEF] rounded-lg hover:border-[#E5006D] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-[#E5006D]" />
                      <span>iPhone হোম স্ক্রিনে যোগ করুন</span>
                    </button>
                    {showIOSInstallTip && (
                      <p className="text-xs text-[#52525B] bg-[#F8F8FA] p-3 rounded-lg border border-[#EAECEF]">
                        Safari-এর <strong>Share</strong> আইকনে ট্যাপ করে <strong>Add to Home Screen</strong> নির্বাচন করুন।
                      </p>
                    )}
                  </div>
                )}

                {(isAdmin || isAdminEmail(user.email)) && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdmin();
                    }}
                    className="w-full py-2.5 text-sm font-semibold bg-[#FDF2F7] text-[#E5006D] border border-[#E5006D]/25 rounded-lg hover:bg-[#E5006D] hover:text-white transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {isAdmin
                        ? 'অ্যাডমিন শপ ড্যাশবোর্ড খুলুন'
                        : 'অ্যাডমিন প্যানেল (ইমেইল যাচাই করুন)'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    void signOutAdmin();
                  }}
                  className="w-full py-2.5 text-sm font-medium text-[#52525B] border border-[#EAECEF] rounded-lg hover:text-red-600 hover:border-red-200 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>লগআউট করুন</span>
                </button>
              </div>
            </>
          ) : (
            /* Automatic Live Delivery & Payment Tracking Section */
            <div className="space-y-4">
              {deliveryMsg && (
                <div className="p-3 rounded-xl bg-[#FDF2F7] border border-[#E5006D]/25 text-xs font-medium text-[#111111]">
                  {deliveryMsg}
                </div>
              )}

              {orders.length === 0 ? (
                <div className="p-8 text-center border border-[#EAECEF] rounded-2xl bg-[#F8F8FA] space-y-2">
                  <PackageCheck className="w-8 h-8 text-[#52525B] mx-auto" />
                  <p className="text-sm font-medium text-[#111111]">
                    এখনো কোনো অর্ডার বা ডেলিভারি নেই
                  </p>
                  <p className="text-xs text-[#52525B]">
                    পণ্য অর্ডার করলে এখানে স্বয়ংক্রিয়ভাবে ডেলিভারি ও পেমেন্ট স্ট্যাটাস দেখা যাবে।
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {orders.map((order) => {
                    const stepIndex =
                      order.status === 'delivered'
                        ? 3
                        : order.status === 'confirmed'
                          ? 2
                          : order.status === 'cancelled'
                            ? 0
                            : 1;
                    const needsPaymentProof =
                      (order.payableNow ?? 0) > 0 &&
                      (order.paymentStatus === 'pending' ||
                        order.paymentStatus === 'rejected');

                    return (
                      <div
                        key={order.id}
                        className="border border-[#EAECEF] rounded-2xl p-4 space-y-3 bg-white"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-[#111111] tabular-nums">
                              {order.orderNumber}
                            </p>
                            <p className="text-xs text-[#52525B] inline-flex items-center gap-1 mt-0.5">
                              <Truck className="w-3.5 h-3.5 text-[#E5006D]" />
                              <span>
                                {order.deliveryZone
                                  ? DELIVERY_ZONE_LABELS[order.deliveryZone]
                                  : order.location}
                              </span>
                            </p>
                          </div>
                          <span className="text-xs font-semibold text-[#E5006D]">
                            {STATUS_LABELS[order.status]}
                          </span>
                        </div>

                        {/* Automatic 3-step delivery progress bar */}
                        {order.status !== 'cancelled' && (
                          <div className="grid grid-cols-3 gap-1.5 text-[11px] font-medium">
                            {[
                              { idx: 1, label: 'অপেক্ষমান' },
                              { idx: 2, label: 'নিশ্চিতকৃত' },
                              { idx: 3, label: 'সম্পন্ন' },
                            ].map((s) => (
                              <div key={s.idx} className="space-y-1">
                                <div
                                  className={`h-1.5 rounded-full ${
                                    stepIndex >= s.idx ? 'bg-[#E5006D]' : 'bg-[#EAECEF]'
                                  }`}
                                />
                                <span
                                  className={
                                    stepIndex >= s.idx ? 'text-[#111111]' : 'text-[#52525B]'
                                  }
                                >
                                  {s.label}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B] pt-2 border-t border-[#EAECEF]">
                          <span>
                            পেমেন্ট:{' '}
                            <strong
                              className={
                                order.paymentStatus === 'verified'
                                  ? 'text-emerald-700'
                                  : order.paymentStatus === 'rejected'
                                    ? 'text-red-600'
                                    : order.paymentStatus === 'submitted'
                                      ? 'text-blue-700'
                                      : 'text-amber-700'
                              }
                            >
                              {order.paymentStatus === 'verified'
                                ? 'যাচাইকৃত'
                                : order.paymentStatus === 'submitted'
                                  ? 'TrxID জমা (রিভিউ বাকি)'
                                  : order.paymentStatus === 'rejected'
                                    ? 'পুনরায় প্রমাণ দিন'
                                    : 'পেমেন্ট অপেক্ষমান'}
                            </strong>
                          </span>
                          <span className="font-bold text-[#111111] tabular-nums">
                            ৳ {order.totalPrice.toLocaleString('bn-BD')}
                          </span>
                        </div>

                        {order.parcelOtp && (
                          <div className="flex items-center gap-2 text-xs text-[#52525B]">
                            <KeyRound className="w-3.5 h-3.5 text-[#E5006D]" />
                            <span>
                              পার্সেল OTP:{' '}
                              <strong className="tracking-widest text-[#E5006D] tabular-nums">
                                {order.parcelOtp}
                              </strong>
                            </span>
                          </div>
                        )}

                        {needsPaymentProof && (
                          <div className="space-y-2.5 pt-2 border-t border-[#EAECEF]">
                            <div className="flex flex-wrap gap-2">
                              <a
                                href={buildOrderWhatsAppHref(settings, order)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#16A34A] text-white rounded-lg hover:bg-[#15803D]"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>WhatsApp-এ পাঠান</span>
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  setSubmittingOrderId((curr) =>
                                    curr === order.id ? null : order.id
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#E5006D] text-[#E5006D] rounded-lg hover:bg-[#FDF2F7] cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>এখানেই TrxID / SS দিন</span>
                              </button>
                            </div>

                            {submittingOrderId === order.id && (
                              <div className="p-3 rounded-xl bg-[#F8F8FA] border border-[#EAECEF] space-y-2.5">
                                <div className="grid grid-cols-2 gap-2">
                                  <select
                                    value={proofChannel}
                                    onChange={(e) =>
                                      setProofChannel(e.target.value as PaymentChannel)
                                    }
                                    className="px-2.5 py-1.5 text-xs border border-[#EAECEF] rounded-lg bg-white"
                                  >
                                    <option value="bkash">bKash</option>
                                    <option value="nagad">Nagad</option>
                                  </select>
                                  <input
                                    type="tel"
                                    value={proofSender}
                                    onChange={(e) => setProofSender(e.target.value)}
                                    placeholder="প্রেরক নম্বর"
                                    className="px-2.5 py-1.5 text-xs border border-[#EAECEF] rounded-lg bg-white"
                                  />
                                </div>
                                <input
                                  type="text"
                                  value={proofTrxId}
                                  onChange={(e) => setProofTrxId(e.target.value)}
                                  placeholder="Transaction ID (TrxID)"
                                  className="w-full px-2.5 py-1.5 text-xs border border-[#EAECEF] rounded-lg bg-white uppercase"
                                />
                                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#EAECEF] rounded-lg cursor-pointer hover:border-[#E5006D]">
                                  <Upload className="w-3.5 h-3.5 text-[#E5006D]" />
                                  <span>
                                    {proofUploading
                                      ? 'আপলোড হচ্ছে...'
                                      : proofShotUrl
                                        ? 'স্ক্রিনশট যুক্ত হয়েছে'
                                        : 'স্ক্রিনশট আপলোড করুন'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    disabled={proofUploading}
                                    onChange={handleProofShotUpload}
                                    className="hidden"
                                  />
                                </label>
                                <button
                                  type="button"
                                  disabled={proofSaving || proofUploading}
                                  onClick={() => void handleSubmitOrderProof(order)}
                                  className="w-full py-2 text-xs font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] disabled:opacity-50 cursor-pointer"
                                >
                                  {proofSaving ? 'জমা হচ্ছে...' : 'পেমেন্ট প্রমাণ জমা দিন'}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
