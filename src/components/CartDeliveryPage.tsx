import { User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Check,
  Copy,
  KeyRound,
  LogIn,
  MapPin,
  MessageCircle,
  Minus,
  PackageCheck,
  Phone,
  Plus,
  ShoppingCart,
  Store,
  Trash2,
  Truck,
  Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  buildOrderWhatsAppHref,
  DEFAULT_MFS_NUMBER,
  DEFAULT_WHATSAPP_NUMBER,
  formatWhatsAppHref,
  getColorSwatchStyle,
  isCosmeticsVariety,
  MFS_ACCOUNT_TYPE_LABELS,
} from '../data/starterCatalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CartItem, Order, OrderStatus, PaymentStatus, ShopSettings } from '../types';

interface CartDeliveryPageProps {
  user: User | null;
  guestOrders?: Order[];
  items: CartItem[];
  settings: ShopSettings;
  onUpdateQuantity: (productId: string, colorName: string, delta: number) => void;
  onRemoveItem: (productId: string, colorName: string) => void;
  onProceedToCheckout: () => void;
  onExploreProducts: () => void;
  onRequestLogin?: () => void;
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'অপেক্ষমান',
  confirmed: 'নিশ্চিতকৃত',
  delivered: 'ডেলিভারি সম্পন্ন',
  cancelled: 'বাতিল',
};

const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; className: string }
> = {
  pending: {
    label: 'পেমেন্ট অপেক্ষমান',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  submitted: {
    label: 'TrxID জমা (রিভিউ বাকি)',
    className: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  verified: {
    label: 'যাচাইকৃত',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  rejected: {
    label: 'পুনরায় প্রমাণ দিন',
    className: 'bg-red-50 text-red-700 border-red-200',
  },
};

function getTimestampMillis(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val) {
    const fn = (val as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  return 0;
}

export function CartDeliveryPage({
  user,
  guestOrders = [],
  items,
  settings,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
  onExploreProducts,
  onRequestLogin,
}: CartDeliveryPageProps) {
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setMyOrders([]);
      return;
    }

    const q = query(
      collection(db, 'orders'),
      where('userId', '==', user.uid),
      limit(30)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Order, 'id'>),
          }))
          .sort(
            (a, b) =>
              getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
          );
        setMyOrders(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'orders');
      }
    );
    return unsubscribe;
  }, [user]);

  const displayedOrders = user ? myOrders : guestOrders;

  const handleCopyOtp = async (orderId: string, otp: string) => {
    try {
      await navigator.clipboard.writeText(otp);
      setCopiedOrderId(orderId);
      setTimeout(() => {
        setCopiedOrderId((curr) => (curr === orderId ? null : curr));
      }, 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EAECEF]">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#FDF2F7] text-[#E5006D] flex items-center justify-center">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[#111111]">
              শপিং ব্যাগ ও ডেলিভারি
            </h1>
            <p className="text-xs text-[#52525B]">
              পণ্য যাচাই করে হোম ডেলিভারি বা শপ পিকআপ বুকিং দিন
            </p>
          </div>
        </div>
      </div>

      {/* Cart & Delivery Info Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Cart Items */}
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#111111]">
            আপনার ব্যাগের পণ্য ({items.length.toLocaleString('bn-BD')})
          </h2>

          {items.length === 0 ? (
            <div className="p-8 text-center border border-[#EAECEF] rounded-2xl bg-[#F8F8FA] space-y-3">
              <p className="text-sm font-medium text-[#111111]">
                আপনার শপিং ব্যাগ বর্তমানে খালি।
              </p>
              <p className="text-xs text-[#52525B]">
                পছন্দের পোশাক বা অ্যাক্সেসরিজ ব্যাগে যোগ করুন।
              </p>
              <button
                type="button"
                onClick={onExploreProducts}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-[#E5006D] transition-colors cursor-pointer"
              >
                পণ্য দেখুন
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={`${item.product.id}-${item.selectedColor.name}`}
                  className="flex gap-4 p-4 border border-[#EAECEF] rounded-2xl bg-white"
                >
                  <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#F8F8FA] border border-[#EAECEF] shrink-0">
                    {item.product.images[0] && (
                      <img
                        src={item.product.images[0]}
                        alt={item.product.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#111111] line-clamp-1">
                        {item.product.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          onRemoveItem(item.product.id, item.selectedColor.name)
                        }
                        aria-label="পণ্য সরান"
                        className="text-[#52525B] hover:text-red-600 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 mt-1 text-xs text-[#52525B]">
                      <span
                        className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                        style={getColorSwatchStyle(
                          item.selectedColor.hex,
                          item.selectedColor.name
                        )}
                      />
                      <span>
                        {isCosmeticsVariety(item.product.variety) ? 'শেড' : 'রঙ'}:{' '}
                        {item.selectedColor.name}
                      </span>
                    </div>

                    <div className="flex items-center justify-between mt-3">
                      <div className="inline-flex items-center border border-[#EAECEF] rounded-lg">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(
                              item.product.id,
                              item.selectedColor.name,
                              -1
                            )
                          }
                          aria-label="পরিমাণ কমান"
                          className="p-1.5 text-[#52525B] hover:text-[#111111] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-3 text-xs font-semibold tabular-nums">
                          {item.quantity.toLocaleString('bn-BD')}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(
                              item.product.id,
                              item.selectedColor.name,
                              1
                            )
                          }
                          aria-label="পরিমাণ বাড়ান"
                          className="p-1.5 text-[#52525B] hover:text-[#111111] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="text-sm font-bold text-[#111111] tabular-nums">
                        ৳ {(item.product.price * item.quantity).toLocaleString('bn-BD')}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Delivery Info & Checkout CTA */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 border border-[#EAECEF] rounded-2xl bg-[#F8F8FA] space-y-4">
            <h2 className="font-display text-base font-bold text-[#111111] flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#E5006D]" />
              <span>ডেলিভারি ও পিকআপ সারাংশ</span>
            </h2>

            <div className="space-y-2 text-xs text-[#52525B]">
              <div className="flex justify-between">
                <span>ডিমলা / নীলফামারী ডেলিভারি</span>
                <span className="font-semibold text-[#111111] tabular-nums">
                  ৳ {(settings.deliveryChargeDimla ?? 50).toLocaleString('bn-BD')}
                </span>
              </div>
              <div className="flex justify-between">
                <span>ঢাকার ভেতরে হোম ডেলিভারি</span>
                <span className="font-semibold text-[#111111] tabular-nums">
                  ৳ {settings.deliveryChargeInside.toLocaleString('bn-BD')}
                </span>
              </div>
              <div className="flex justify-between">
                <span>ঢাকার বাইরে হোম ডেলিভারি</span>
                <span className="font-semibold text-[#111111] tabular-nums">
                  ৳ {settings.deliveryChargeOutside.toLocaleString('bn-BD')}
                </span>
              </div>
              <div className="flex justify-between">
                <span>শপ পিকআপ / বুকিং</span>
                <span className="font-semibold text-[#E5006D]">বিনামূল্যে</span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#EAECEF] flex items-start gap-2 text-xs text-[#52525B]">
              <Wallet className="w-4 h-4 text-[#E5006D] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold text-[#111111]">
                  bKash ও Nagad ({MFS_ACCOUNT_TYPE_LABELS[settings.mfsAccountType || 'personal']})
                </p>
                <p className="font-bold text-[#E5006D] tabular-nums">
                  {settings.bkashNumber || DEFAULT_MFS_NUMBER}
                </p>
                <p className="text-[11px]">
                  COD-এ অগ্রিম ডেলিভারি চার্জ অথবা সম্পূর্ণ অনলাইন পেমেন্ট
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#EAECEF] flex items-start gap-2 text-xs text-[#52525B]">
              <MapPin className="w-4 h-4 text-[#E5006D] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-[#111111]">শপ পিকআপ ঠিকানা</p>
                <p>{settings.pickupAddress}</p>
                <p>{settings.pickupHours}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
                  <a
                    href={`tel:${settings.contactPhone}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#111111] hover:text-[#E5006D] tabular-nums"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#E5006D]" />
                    <span>{settings.contactPhone}</span>
                  </a>
                  <a
                    href={formatWhatsAppHref(
                      settings.whatsappNumber || DEFAULT_WHATSAPP_NUMBER,
                      'আসসালামু আলাইকুম, FeshoraBD অর্ডার/পেমেন্ট সম্পর্কে জানতে চাই।'
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline tabular-nums"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp: {settings.whatsappNumber || DEFAULT_WHATSAPP_NUMBER}</span>
                  </a>
                </div>
              </div>
            </div>

            {items.length > 0 && (
              <div className="pt-3 border-t border-[#EAECEF] space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#52525B]">পণ্যের সাবটোটাল</span>
                  <span className="text-lg font-bold text-[#E5006D] tabular-nums">
                    ৳ {subtotal.toLocaleString('bn-BD')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onProceedToCheckout}
                  className="w-full py-3 text-sm font-semibold bg-[#E5006D] text-white rounded-xl hover:bg-[#C2005B] transition-colors cursor-pointer"
                >
                  ডেলিভারি / পিকআপ অর্ডার করুন
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* My Orders & Delivery Tracking */}
      <div className="pt-4 border-t border-[#EAECEF] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PackageCheck className="w-5 h-5 text-[#E5006D]" />
            <h2 className="font-display text-lg font-bold text-[#111111]">
              আমার অর্ডার ও ডেলিভারি তালিকা ({displayedOrders.length.toLocaleString('bn-BD')})
            </h2>
          </div>
          {!user && onRequestLogin && (
            <button
              type="button"
              onClick={onRequestLogin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#EAECEF] rounded-lg text-[#111111] hover:border-[#E5006D] hover:text-[#E5006D] transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>সব ডিভাইসে সিঙ্ক করতে লগইন করুন</span>
            </button>
          )}
        </div>

        {!user && (
          <p className="text-xs text-[#52525B] bg-[#F8F8FA] border border-[#EAECEF] rounded-xl px-3.5 py-2.5">
            গেস্ট মোডে করা আপনার এই ডিভাইসের সাম্প্রতিক অর্ডারসমূহ নিচে দেখানো হচ্ছে। প্রতিটি পার্সেলের OTP ডেলিভারির সময় রাইডারকে দেখান।
          </p>
        )}

        {displayedOrders.length === 0 ? (
          <div className="p-8 text-center border border-[#EAECEF] rounded-2xl bg-[#F8F8FA] text-sm text-[#52525B]">
            এখনো কোনো অর্ডার করা হয়নি।
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {displayedOrders.map((order) => (
              <div
                key={order.id}
                className="border border-[#EAECEF] rounded-2xl bg-white p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EAECEF]">
                  <div>
                    <p className="text-sm font-bold text-[#111111] tabular-nums">
                      {order.orderNumber}
                    </p>
                    <p className="text-xs text-[#52525B] inline-flex items-center gap-1 mt-0.5">
                      {order.orderType === 'pickup' ? (
                        <>
                          <Store className="w-3.5 h-3.5 text-[#E5006D]" />
                          <span>পিকআপ ও বুকিং</span>
                        </>
                      ) : (
                        <>
                          <Truck className="w-3.5 h-3.5 text-[#E5006D]" />
                          <span>হোম ডেলিভারি</span>
                        </>
                      )}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 text-xs font-semibold rounded-md bg-[#FDF2F7] text-[#E5006D] border border-[#E5006D]/20">
                    {STATUS_LABELS[order.status]}
                  </span>
                </div>

                {order.parcelOtp && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FDF2F7] border border-[#E5006D]/20">
                    <div className="flex items-center gap-2 min-w-0">
                      <KeyRound className="w-4 h-4 text-[#E5006D] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[#52525B]">
                          পার্সেল ডেলিভারি OTP
                        </p>
                        <p className="text-sm font-bold tracking-[0.2em] text-[#E5006D] tabular-nums">
                          {order.parcelOtp}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {order.otpVerified && (
                        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                          যাচাইকৃত
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCopyOtp(order.id, order.parcelOtp!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white border border-[#E5006D]/25 text-[#111111] rounded-lg hover:bg-[#E5006D] hover:text-white transition-colors cursor-pointer"
                      >
                        {copiedOrderId === order.id ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>কপি</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>কপি</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  {order.items.map((it, idx) => (
                    <div
                      key={`${it.productId}-${idx}`}
                      className="flex items-center justify-between text-xs text-[#52525B]"
                    >
                      <span className="truncate text-[#111111]">
                        {it.name} ({it.colorName}) × {it.quantity.toLocaleString('bn-BD')}
                      </span>
                      <span className="font-semibold text-[#111111] tabular-nums shrink-0 ml-2">
                        ৳ {(it.price * it.quantity).toLocaleString('bn-BD')}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Payment summary & WhatsApp proof action */}
                <div className="rounded-xl bg-[#F8F8FA] border border-[#EAECEF] p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#111111]">
                      <Wallet className="w-3.5 h-3.5 text-[#E5006D]" />
                      {order.paymentMethod === 'online_full'
                        ? 'সম্পূর্ণ অনলাইন পেমেন্ট'
                        : 'ক্যাশ অন ডেলিভারি (অগ্রিম চার্জ)'}
                      {order.paymentChannel
                        ? ` · ${
                            order.paymentChannel === 'bkash'
                              ? 'bKash'
                              : order.paymentChannel === 'nagad'
                                ? 'Nagad'
                                : 'গেটওয়ে'
                          }`
                        : ''}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                        PAYMENT_STATUS_META[order.paymentStatus || 'pending'].className
                      }`}
                    >
                      {PAYMENT_STATUS_META[order.paymentStatus || 'pending'].label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52525B] tabular-nums">
                    <span>
                      এখন প্রাপ্য:{' '}
                      <strong className="text-[#111111]">
                        ৳ {(order.payableNow ?? order.totalPrice).toLocaleString('bn-BD')}
                      </strong>
                    </span>
                    <span>
                      ডেলিভারিতে বাকি:{' '}
                      <strong className="text-[#111111]">
                        ৳ {(order.dueOnDelivery ?? 0).toLocaleString('bn-BD')}
                      </strong>
                    </span>
                  </div>

                  {(order.paymentTrxId || order.paymentScreenshotUrl) && (
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#EAECEF]">
                      <div className="text-[11px] text-[#52525B] min-w-0">
                        {order.paymentTrxId && (
                          <p className="truncate">
                            TrxID:{' '}
                            <strong className="text-[#111111] tabular-nums">
                              {order.paymentTrxId}
                            </strong>
                          </p>
                        )}
                      </div>
                      {order.paymentScreenshotUrl && (
                        <a
                          href={order.paymentScreenshotUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0"
                        >
                          <img
                            src={order.paymentScreenshotUrl}
                            alt="পেমেন্ট স্ক্রিনশট"
                            className="w-10 h-10 rounded-lg object-cover border border-[#EAECEF]"
                          />
                        </a>
                      )}
                    </div>
                  )}

                  {order.paymentStatus !== 'verified' && (
                    <a
                      href={buildOrderWhatsAppHref(settings, order)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp-এ পেমেন্ট প্রমাণ পাঠান</span>
                    </a>
                  )}
                </div>

                <div className="pt-2 border-t border-[#EAECEF] flex items-center justify-between text-xs">
                  <span className="text-[#52525B] truncate max-w-[60%]">
                    {order.location} · {order.address}
                  </span>
                  <span className="font-bold text-[#E5006D] text-sm tabular-nums">
                    ৳ {order.totalPrice.toLocaleString('bn-BD')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
