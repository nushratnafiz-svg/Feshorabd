import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  CopyPlus,
  ExternalLink,
  Eye,
  FolderOpen,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Trash2,
  Truck,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ADMIN_EMAILS,
  buildOrderWhatsAppHref,
  COSMETICS_SHADE_PRESETS,
  DEFAULT_MFS_NUMBER,
  DEFAULT_WHATSAPP_NUMBER,
  DELIVERY_ZONE_LABELS,
  FASHION_COLOR_PRESETS,
  FESHORA_LOGO_URL,
  getColorSwatchStyle,
  isAdminEmail,
  isCosmeticsVariety,
  MFS_ACCOUNT_TYPE_LABELS,
  MULTICOLOR_OPTION,
  ORDER_NOTIFICATION_EMAIL,
  productHasMulticolor,
  STARTER_VARIETIES,
} from '../data/starterCatalog';
import {
  db,
  DriveImageFile,
  handleFirestoreError,
  listDriveImages,
  OperationType,
  sendAdminVerificationEmail,
  sendOrderEmailViaGmail,
  signInAdminWithEmail,
  signInAdminWithGoogle,
  signOutAdmin,
} from '../firebase';
import {
  ChatThread,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductColor,
  Promotion,
  ShopSettings,
  Variety,
} from '../types';
import { AdminChatInbox } from './AdminChatInbox';
import { AdminUsersTab } from './AdminUsersTab';

interface AdminPanelProps {
  user: User | null;
  accessToken: string | null;
  isAdmin: boolean;
  products: Product[];
  varieties: Variety[];
  promotions: Promotion[];
  settings: ShopSettings;
  onRefreshCatalog: () => Promise<void>;
  onRefreshAuth: () => Promise<boolean>;
  onBackToStore: () => void;
}

type AdminTab =
  | 'overview'
  | 'products'
  | 'orders'
  | 'chats'
  | 'varieties_ads'
  | 'admins'
  | 'settings';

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
    label: 'পেমেন্ট যাচাইকৃত',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  rejected: {
    label: 'পুনরায় প্রমাণ চাওয়া হয়েছে',
    className: 'bg-red-50 text-red-700 border-red-200',
  },
};

export function AdminPanel({
  user,
  accessToken,
  isAdmin,
  products,
  varieties,
  promotions,
  settings,
  onRefreshCatalog,
  onRefreshAuth,
  onBackToStore,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authHelpVisible, setAuthHelpVisible] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Real-time Orders & WhatsApp-style Chats
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderTypeFilter, setOrderTypeFilter] = useState<'all' | 'home_delivery' | 'pickup'>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const [previewScreenshotUrl, setPreviewScreenshotUrl] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [copiedOrderOtpId, setCopiedOrderOtpId] = useState<string | null>(null);
  const [copiedOrderSummaryId, setCopiedOrderSummaryId] = useState<string | null>(null);
  const seenOrderIdsRef = useRef<Set<string> | null>(null);
  const [chatThreads, setChatThreads] = useState<ChatThread[]>([]);

  // Product filter + editor state
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('all');
  const [productStockFilter, setProductStockFilter] = useState<'all' | 'in_stock' | 'out_of_stock'>(
    'all'
  );
  const [togglingStockId, setTogglingStockId] = useState<string | null>(null);
  const productListRef = useRef<HTMLDivElement | null>(null);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodVariety, setProdVariety] = useState(varieties[0]?.name || 'থ্রি-পিস');
  const [prodDesc, setProdDesc] = useState('');
  const [prodTagline, setProdTagline] = useState('');
  const [prodImages, setProdImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [prodColors, setProdColors] = useState<ProductColor[]>([
    { name: 'রোজ ম্যাজেন্টা', hex: '#E5006D' },
  ]);
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#111111');
  const [colorPaletteTab, setColorPaletteTab] = useState<'fashion' | 'cosmetics'>('fashion');
  const [prodIsNew, setProdIsNew] = useState(true);
  const [prodIsFeatured, setProdIsFeatured] = useState(true);
  const [prodInStock, setProdInStock] = useState(true);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Google Drive picker state
  const [driveModalTarget, setDriveModalTarget] = useState<
    'product' | 'promo' | 'hero' | null
  >(null);
  const [driveFiles, setDriveFiles] = useState<DriveImageFile[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);

  // Variety & Promo state
  const [newVarietyName, setNewVarietyName] = useState('');
  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);
  const [promoTitle, setPromoTitle] = useState('');
  const [promoSubtitle, setPromoSubtitle] = useState('');
  const [promoImageUrl, setPromoImageUrl] = useState('');
  const [promoProductId, setPromoProductId] = useState('');
  const [promoActive, setPromoActive] = useState(true);

  // Settings state
  const [pickupAddress, setPickupAddress] = useState(settings.pickupAddress);
  const [pickupHours, setPickupHours] = useState(settings.pickupHours);
  const [contactPhone, setContactPhone] = useState(settings.contactPhone);
  const [whatsappNumber, setWhatsappNumber] = useState(
    settings.whatsappNumber || DEFAULT_WHATSAPP_NUMBER
  );
  const [bkashNumber, setBkashNumber] = useState(
    settings.bkashNumber || DEFAULT_MFS_NUMBER
  );
  const [nagadNumber, setNagadNumber] = useState(
    settings.nagadNumber || DEFAULT_MFS_NUMBER
  );
  const [mfsAccountType, setMfsAccountType] = useState<'personal' | 'merchant' | 'agent'>(
    settings.mfsAccountType || 'personal'
  );
  const [facebookUrl, setFacebookUrl] = useState(settings.facebookUrl);
  const [deliveryDimla, setDeliveryDimla] = useState(
    String(settings.deliveryChargeDimla ?? 50)
  );
  const [deliveryInside, setDeliveryInside] = useState(
    String(settings.deliveryChargeInside)
  );
  const [deliveryOutside, setDeliveryOutside] = useState(
    String(settings.deliveryChargeOutside)
  );
  const [heroTagline, setHeroTagline] = useState(settings.heroTagline || '');
  const [heroHeadline, setHeroHeadline] = useState(settings.heroHeadline || '');
  const [heroSlogan, setHeroSlogan] = useState(settings.heroSlogan || '');
  const [heroBannerLabel, setHeroBannerLabel] = useState(
    settings.heroBannerLabel || ''
  );
  const [heroBannerTitle, setHeroBannerTitle] = useState(
    settings.heroBannerTitle || ''
  );
  const [heroBannerSubtitle, setHeroBannerSubtitle] = useState(
    settings.heroBannerSubtitle || ''
  );
  const [heroBannerImageUrl, setHeroBannerImageUrl] = useState(
    settings.heroBannerImageUrl || ''
  );
  const [savingHero, setSavingHero] = useState(false);
  const [gatewayStatus, setGatewayStatus] = useState<{
    bkashApiConfigured: boolean;
    sslcommerzConfigured: boolean;
    autoVerificationAvailable: boolean;
    activeProvider: string;
  } | null>(null);

  // Explicit Confirmation Modal state
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    setPickupAddress(settings.pickupAddress);
    setPickupHours(settings.pickupHours);
    setContactPhone(settings.contactPhone);
    setWhatsappNumber(settings.whatsappNumber || DEFAULT_WHATSAPP_NUMBER);
    setBkashNumber(settings.bkashNumber || DEFAULT_MFS_NUMBER);
    setNagadNumber(settings.nagadNumber || DEFAULT_MFS_NUMBER);
    setMfsAccountType(settings.mfsAccountType || 'personal');
    setFacebookUrl(settings.facebookUrl);
    setDeliveryDimla(String(settings.deliveryChargeDimla ?? 50));
    setDeliveryInside(String(settings.deliveryChargeInside));
    setDeliveryOutside(String(settings.deliveryChargeOutside));
    setHeroTagline(settings.heroTagline || '');
    setHeroHeadline(settings.heroHeadline || '');
    setHeroSlogan(settings.heroSlogan || '');
    setHeroBannerLabel(settings.heroBannerLabel || '');
    setHeroBannerTitle(settings.heroBannerTitle || '');
    setHeroBannerSubtitle(settings.heroBannerSubtitle || '');
    setHeroBannerImageUrl(settings.heroBannerImageUrl || '');
  }, [settings]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    fetch('/api/payments/gateway-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setGatewayStatus(data);
      })
      .catch(() => {
        // Ignore network error silently
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) {
      setOrders([]);
      seenOrderIdsRef.current = null;
      return;
    }
    const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(60));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Order, 'id'>),
        }));

        if (seenOrderIdsRef.current === null) {
          seenOrderIdsRef.current = new Set(list.map((o) => o.id));
        } else {
          const newOrders = list.filter((o) => !seenOrderIdsRef.current!.has(o.id));
          if (newOrders.length > 0) {
            const newest = newOrders[0];
            setStatusNotice(
              `নতুন অর্ডার এসেছে: ${newest.orderNumber} (${newest.customerName})${
                newest.parcelOtp ? ` · OTP: ${newest.parcelOtp}` : ''
              }`
            );
          }
          seenOrderIdsRef.current = new Set(list.map((o) => o.id));
        }

        setOrders(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );
    return unsubscribe;
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) {
      setChatThreads([]);
      return;
    }
    const q = query(collection(db, 'chats'), orderBy('updatedAt', 'desc'), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatThread, 'id'>),
        }));
        setChatThreads(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'chats');
      }
    );
    return unsubscribe;
  }, [isAdmin]);

  const unreadChatsCount = useMemo(
    () => chatThreads.filter((t) => t.unreadByAdmin).length,
    [chatThreads]
  );

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );

  const confirmedOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'confirmed').length,
    [orders]
  );

  const deliveredOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'delivered').length,
    [orders]
  );

  const totalSalesAmount = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + (o.totalPrice || 0), 0),
    [orders]
  );

  useEffect(() => {
    if (!statusNotice) return;
    if (statusNotice.includes('মুছে ফেলা হচ্ছে')) return;
    const isOrderAlert = statusNotice.startsWith('নতুন অর্ডার এসেছে');
    const timer = window.setTimeout(() => {
      setStatusNotice(null);
    }, isOrderAlert ? 8000 : 4500);
    return () => window.clearTimeout(timer);
  }, [statusNotice]);

  const submittedPaymentsCount = useMemo(
    () => orders.filter((o) => o.paymentStatus === 'submitted').length,
    [orders]
  );

  const inStockCount = useMemo(
    () => products.filter((p) => p.inStock).length,
    [products]
  );

  const outOfStockCount = useMemo(
    () => products.filter((p) => !p.inStock).length,
    [products]
  );

  const newProductsCount = useMemo(
    () => products.filter((p) => p.isNew).length,
    [products]
  );

  const availableVarietyNames = useMemo(() => {
    const names =
      varieties.length > 0
        ? varieties.map((v) => v.name)
        : STARTER_VARIETIES.map((v) => v.name);
    const set = new Set(names);
    if (prodVariety.trim()) set.add(prodVariety.trim());
    return Array.from(set);
  }, [varieties, prodVariety]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (productCategoryFilter !== 'all' && p.variety !== productCategoryFilter) {
        return false;
      }
      if (productStockFilter === 'in_stock' && !p.inStock) return false;
      if (productStockFilter === 'out_of_stock' && p.inStock) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.variety.toLowerCase().includes(q) ||
        (p.adTagline || '').toLowerCase().includes(q)
      );
    });
  }, [products, productSearch, productCategoryFilter, productStockFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (orderTypeFilter !== 'all' && o.orderType !== orderTypeFilter) return false;
      if (paymentFilter !== 'all' && (o.paymentStatus || 'pending') !== paymentFilter) {
        return false;
      }
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q) ||
        (o.parcelOtp || '').toLowerCase().includes(q) ||
        (o.paymentTrxId || '').toLowerCase().includes(q) ||
        (o.paymentSenderNumber || '').toLowerCase().includes(q) ||
        (o.location || '').toLowerCase().includes(q)
      );
    });
  }, [orders, orderStatusFilter, orderTypeFilter, paymentFilter, orderSearch]);

  const buildOrderSummaryText = (order: Order) => {
    const itemLines = order.items
      .map(
        (it, idx) =>
          `${idx + 1}. ${it.name} (${it.colorName}) × ${it.quantity} = ৳${it.price * it.quantity}`
      )
      .join('\n');
    return [
      `অর্ডার নম্বর: ${order.orderNumber}`,
      order.parcelOtp ? `পার্সেল OTP: ${order.parcelOtp}` : '',
      `ধরন: ${order.orderType === 'pickup' ? 'শপ পিকআপ বুকিং' : 'হোম ডেলিভারি'}`,
      `অ্যাকাউন্ট: ${order.userId ? 'নিবন্ধিত কাস্টমার' : 'গেস্ট অর্ডার'}`,
      `গ্রাহক: ${order.customerName}`,
      `মোবাইল: ${order.phone}`,
      `ঠিকানা: ${order.location} — ${order.address}`,
      '',
      'পণ্যসমূহ:',
      itemLines,
      '',
      `সাবটোটাল: ৳${order.subtotal}`,
      `ডেলিভারি চার্জ: ৳${order.deliveryCharge}`,
      `সর্বমোট: ৳${order.totalPrice}`,
      order.notes ? `নোট: ${order.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const buildOrderMailtoHref = (order: Order) => {
    const subject = encodeURIComponent(
      `[FeshoraBD অর্ডার] ${order.orderNumber}${
        order.parcelOtp ? ` [OTP: ${order.parcelOtp}]` : ''
      } - ${order.customerName}`
    );
    const body = encodeURIComponent(buildOrderSummaryText(order));
    return `mailto:${ORDER_NOTIFICATION_EMAIL}?subject=${subject}&body=${body}`;
  };

  const handleCopyOrderOtp = async (orderId: string, otp: string) => {
    try {
      await navigator.clipboard.writeText(otp);
      setCopiedOrderOtpId(orderId);
      setTimeout(() => {
        setCopiedOrderOtpId((curr) => (curr === orderId ? null : curr));
      }, 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyOrderSummary = async (order: Order) => {
    try {
      await navigator.clipboard.writeText(buildOrderSummaryText(order));
      setCopiedOrderSummaryId(order.id);
      setTimeout(() => {
        setCopiedOrderSummaryId((curr) => (curr === order.id ? null : curr));
      }, 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInAdminWithGoogle();
    } catch {
      setAuthError('Google দিয়ে সাইন ইন সম্পন্ন হয়নি। পপ-আপ অনুমতি দিয়ে আবার চেষ্টা করুন।');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    setAuthHelpVisible(false);
    try {
      await signInAdminWithEmail(loginEmail.trim(), loginPassword);
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthHelpVisible(true);
        setAuthError(
          'Firebase Authentication-এ Email/Password পদ্ধতি এখনো সক্রিয় নেই। Google দিয়ে সাইন ইন করুন অথবা Firebase Console থেকে Email/Password চালু করুন।'
        );
      } else if (
        code === 'auth/user-not-found' ||
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password'
      ) {
        setAuthHelpVisible(isAdminEmail(loginEmail));
        setAuthError('ইমেইল বা পাসওয়ার্ড সঠিক নয়। অ্যাকাউন্ট না থাকলে Firebase Console > Users থেকে তৈরি করুন অথবা Google দিয়ে সাইন ইন করুন।');
      } else {
        setAuthError('লগইন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendVerification = async () => {
    if (!user) return;
    setVerifyBusy(true);
    setVerifyMessage(null);
    try {
      await sendAdminVerificationEmail(user);
      setVerifyMessage('ভেরিফিকেশন ইমেইল পাঠানো হয়েছে। ইনবক্স/স্প্যাম ফোল্ডার চেক করে লিংকে ক্লিক করুন।');
    } catch {
      setVerifyMessage('ভেরিফিকেশন ইমেইল পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন অথবা Google দিয়ে লগইন করুন।');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    setVerifyBusy(true);
    setVerifyMessage(null);
    try {
      const verified = await onRefreshAuth();
      if (!verified) {
        setVerifyMessage('ইমেইল এখনো যাচাই হয়নি। ইমেইলের লিংকে ক্লিক করার পর আবার চেষ্টা করুন।');
      }
    } catch {
      setVerifyMessage('স্ট্যাটাস রিফ্রেশ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setVerifyBusy(false);
    }
  };

  const clearCollectionDocs = async (collectionPath: string): Promise<number> => {
    let total = 0;
    while (true) {
      const snap = await getDocs(query(collection(db, collectionPath), limit(100)));
      if (snap.empty) break;
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
      total += snap.size;
      if (snap.size < 100) break;
    }
    return total;
  };

  const handleClearAllTestData = async (includeVarieties = false) => {
    setStatusNotice('ডাটাবেস থেকে সব টেস্ট ডেটা ও পণ্য মুছে ফেলা হচ্ছে...');
    try {
      const [prodCount, promoCount, revCount, orderCount] = await Promise.all([
        clearCollectionDocs('products'),
        clearCollectionDocs('promotions'),
        clearCollectionDocs('reviews'),
        clearCollectionDocs('orders'),
      ]);

      let chatCount = 0;
      while (true) {
        const chatsSnap = await getDocs(query(collection(db, 'chats'), limit(50)));
        if (chatsSnap.empty) break;
        for (const chatDoc of chatsSnap.docs) {
          await clearCollectionDocs(`chats/${chatDoc.id}/messages`);
          await deleteDoc(chatDoc.ref);
          chatCount += 1;
        }
        if (chatsSnap.size < 50) break;
      }

      let varietyCount = 0;
      if (includeVarieties) {
        varietyCount = await clearCollectionDocs('varieties');
      }

      try {
        window.localStorage.removeItem('feshora_guest_orders');
        window.localStorage.removeItem('feshora_cart_guest');
      } catch {
        // Ignore storage error
      }

      await onRefreshCatalog();
      const parts = [
        `${prodCount.toLocaleString('bn-BD')}টি পণ্য`,
        `${promoCount.toLocaleString('bn-BD')}টি বিজ্ঞাপন`,
        `${revCount.toLocaleString('bn-BD')}টি রিভিউ`,
        `${orderCount.toLocaleString('bn-BD')}টি অর্ডার`,
        `${chatCount.toLocaleString('bn-BD')}টি চ্যাট`,
      ];
      if (includeVarieties) {
        parts.push(`${varietyCount.toLocaleString('bn-BD')}টি ক্যাটাগরি`);
      }
      setStatusNotice(`সফলভাবে মুছে ফেলা হয়েছে: ${parts.join(', ')}।`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'products');
    }
  };

  const handleSyncDefaultVarieties = async () => {
    try {
      const existingNames = new Set(varieties.map((v) => v.name));
      for (const v of STARTER_VARIETIES) {
        if (!existingNames.has(v.name)) {
          await setDoc(doc(db, 'varieties', v.id), {
            name: v.name,
            sortOrder: v.sortOrder,
            createdAt: serverTimestamp(),
          });
        }
      }
      await onRefreshCatalog();
      setStatusNotice('থ্রি-পিসসহ সকল নতুন ক্যাটাগরি সিঙ্ক করা হয়েছে।');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'varieties');
    }
  };

  const uploadLocalFile = async (file: File, onUrl: (url: string) => void) => {
    if (!user) return;
    setUploadingImage(true);
    setStatusNotice(null);
    try {
      const idToken = await user.getIdToken();
      const reader = new FileReader();
      const base64 = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('ফাইল পড়া যায়নি'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          data: base64,
        }),
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        setStatusNotice(json.error || 'ছবি আপলোড ব্যর্থ হয়েছে।');
        return;
      }
      onUrl(json.url);
      setStatusNotice('ছবি সফলভাবে আপলোড হয়েছে।');
    } catch {
      setStatusNotice('ছবি আপলোড করতে সমস্যা হয়েছে।');
    } finally {
      setUploadingImage(false);
    }
  };

  const openDrivePicker = async (target: 'product' | 'promo' | 'hero') => {
    if (!accessToken) {
      setStatusNotice('Google Drive ব্যবহার করতে Google দিয়ে সাইন ইন করুন।');
      return;
    }
    setDriveModalTarget(target);
    setLoadingDrive(true);
    try {
      const files = await listDriveImages(accessToken);
      setDriveFiles(files);
    } catch {
      setStatusNotice('Google Drive থেকে ছবি আনা যায়নি।');
      setDriveModalTarget(null);
    } finally {
      setLoadingDrive(false);
    }
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setProdName('');
    setProdPrice('');
    setProdVariety(varieties[0]?.name || 'থ্রি-পিস');
    setProdDesc('');
    setProdTagline('');
    setProdImages([]);
    setProdColors([{ name: 'রোজ ম্যাজেন্টা', hex: '#E5006D' }]);
    setProdIsNew(true);
    setProdIsFeatured(true);
    setProdInStock(true);
  };

  const startEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    setProdName(product.name);
    setProdPrice(String(product.price));
    setProdVariety(product.variety);
    setProdDesc(product.description);
    setProdTagline(product.adTagline || '');
    setProdImages(product.images);
    setProdColors(product.colors);
    setProdIsNew(product.isNew);
    setProdIsFeatured(product.isFeatured);
    setProdInStock(product.inStock);
    setActiveTab('products');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const duplicateProduct = (product: Product) => {
    setEditingProductId(null);
    setProdName(`${product.name} (কপি)`);
    setProdPrice(String(product.price));
    setProdVariety(product.variety);
    setProdDesc(product.description);
    setProdTagline(product.adTagline || '');
    setProdImages([...product.images]);
    setProdColors(product.colors.map((c) => ({ ...c })));
    setProdIsNew(true);
    setProdIsFeatured(product.isFeatured);
    setProdInStock(product.inStock);
    setStatusNotice('পণ্যের তথ্য কপি করা হয়েছে। প্রয়োজনমতো পরিবর্তন করে প্রকাশ করুন।');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleProductStock = async (product: Product) => {
    setTogglingStockId(product.id);
    try {
      const nextStock = !product.inStock;
      await updateDoc(doc(db, 'products', product.id), { inStock: nextStock });
      await onRefreshCatalog();
      setStatusNotice(
        nextStock
          ? `"${product.name}" স্টকে চালু করা হয়েছে।`
          : `"${product.name}" স্টক শেষ হিসেবে চিহ্নিত হয়েছে।`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'products');
    } finally {
      setTogglingStockId(null);
    }
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(prodPrice);
    if (prodName.trim().length < 2 || !numericPrice || numericPrice <= 0) {
      setStatusNotice('অনুগ্রহ করে পণ্যের সঠিক নাম ও মূল্য লিখুন।');
      return;
    }
    if (prodImages.length === 0) {
      setStatusNotice('অন্তত ১টি পণ্যের ছবি যোগ করুন (আপলোড, Drive বা URL)।');
      return;
    }
    if (prodColors.length === 0) {
      setStatusNotice('অন্তত ১টি রঙ যোগ করুন।');
      return;
    }

    setSavingProduct(true);
    setStatusNotice(null);
    try {
      const payload = {
        name: prodName.trim().slice(0, 140),
        description: (prodDesc.trim() || prodName.trim()).slice(0, 2000),
        price: numericPrice,
        variety: prodVariety.trim().slice(0, 60),
        images: prodImages.slice(0, 6),
        colors: prodColors.slice(0, 20),
        isFeatured: prodIsFeatured,
        isNew: prodIsNew,
        inStock: prodInStock,
        adTagline: prodTagline.trim().slice(0, 120),
      };

      if (editingProductId) {
        await updateDoc(doc(db, 'products', editingProductId), payload);
        setStatusNotice('পণ্যের তথ্য আপডেট করা হয়েছে।');
      } else {
        await addDoc(collection(db, 'products'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        setStatusNotice('নতুন পণ্য সফলভাবে শপে যোগ করা হয়েছে!');
      }
      resetProductForm();
      await onRefreshCatalog();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'products');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleAddVariety = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newVarietyName.trim();
    if (!clean) return;
    try {
      await addDoc(collection(db, 'varieties'), {
        name: clean.slice(0, 60),
        sortOrder: varieties.length + 1,
        createdAt: serverTimestamp(),
      });
      setNewVarietyName('');
      await onRefreshCatalog();
      setStatusNotice('নতুন ক্যাটাগরি যোগ করা হয়েছে।');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'varieties');
    }
  };

  const resetPromoForm = () => {
    setEditingPromoId(null);
    setPromoTitle('');
    setPromoSubtitle('');
    setPromoImageUrl('');
    setPromoProductId('');
    setPromoActive(true);
  };

  const handleSavePromotion = async (e: FormEvent) => {
    e.preventDefault();
    if (promoTitle.trim().length < 2 || !promoImageUrl.trim()) {
      setStatusNotice('বিজ্ঞাপনের শিরোনাম ও ছবি উভয়ই প্রয়োজন।');
      return;
    }
    try {
      const payload = {
        title: promoTitle.trim().slice(0, 140),
        subtitle: promoSubtitle.trim().slice(0, 240),
        imageUrl: promoImageUrl.trim().slice(0, 1200),
        productId: promoProductId,
        active: promoActive,
      };
      if (editingPromoId) {
        await updateDoc(doc(db, 'promotions', editingPromoId), payload);
        setStatusNotice('বিজ্ঞাপন ও ব্যানার আপডেট করা হয়েছে।');
      } else {
        await addDoc(collection(db, 'promotions'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        setStatusNotice('নতুন বিজ্ঞাপন ও ব্যানার প্রকাশিত হয়েছে।');
      }
      resetPromoForm();
      await onRefreshCatalog();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'promotions');
    }
  };

  const buildSettingsPayload = () => ({
    pickupAddress: pickupAddress.trim().slice(0, 300),
    pickupHours: pickupHours.trim().slice(0, 120),
    contactPhone: contactPhone.trim().slice(0, 30),
    whatsappNumber: whatsappNumber.trim().slice(0, 30),
    bkashNumber: bkashNumber.trim().slice(0, 30),
    nagadNumber: nagadNumber.trim().slice(0, 30),
    mfsAccountType,
    facebookUrl: facebookUrl.trim().slice(0, 300),
    deliveryChargeDimla: Math.max(0, Number(deliveryDimla) || 0),
    deliveryChargeInside: Math.max(0, Number(deliveryInside) || 0),
    deliveryChargeOutside: Math.max(0, Number(deliveryOutside) || 0),
    heroTagline: heroTagline.trim().slice(0, 140),
    heroHeadline: heroHeadline.trim().slice(0, 160),
    heroSlogan: heroSlogan.trim().slice(0, 140),
    heroBannerLabel: heroBannerLabel.trim().slice(0, 120),
    heroBannerTitle: heroBannerTitle.trim().slice(0, 160),
    heroBannerSubtitle: heroBannerSubtitle.trim().slice(0, 320),
    heroBannerImageUrl: heroBannerImageUrl.trim().slice(0, 1200),
    updatedAt: serverTimestamp(),
  });

  const handleSaveHeroSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingHero(true);
    try {
      await setDoc(doc(db, 'settings', 'main'), buildSettingsPayload());
      await onRefreshCatalog();
      setStatusNotice('প্রথম ব্যানার, ট্যাগ ও স্লোগান সফলভাবে আপডেট হয়েছে!');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/main');
    } finally {
      setSavingHero(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'settings', 'main'), buildSettingsPayload());
      await onRefreshCatalog();
      setStatusNotice('শপ, পেমেন্ট ও ৩-জোন ডেলিভারি সেটিংস সংরক্ষিত হয়েছে।');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/main');
    }
  };

  const runConfirmedAction = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    try {
      await confirmAction.onConfirm();
    } finally {
      setConfirmBusy(false);
      setConfirmAction(null);
    }
  };

  // Dedicated Sign-In Gate if not verified admin
  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen bg-[#F8F8FA] flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white border border-[#EAECEF] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-center gap-3">
            <img
              src={FESHORA_LOGO_URL}
              alt="FeshoraBD"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover border border-[#EAECEF]"
            />
            <div>
              <p className="text-xs font-semibold text-[#E5006D]">
                FeshoraBD অ্যাডমিন ওয়ার্কস্পেস
              </p>
              <h1 className="font-display text-xl font-bold text-[#111111]">
                অ্যাডমিন লগইন করুন
              </h1>
            </div>
          </div>

          {user && !isAdmin && (
            isAdminEmail(user.email) && !user.emailVerified ? (
              <div className="p-4 rounded-xl bg-[#FDF2F7] border border-[#E5006D]/25 text-xs text-[#111111] space-y-3">
                <p className="leading-relaxed">
                  <strong>{user.email}</strong> অনুমোদিত অ্যাডমিন ইমেইল হিসেবে যুক্ত আছে। নিরাপত্তার জন্য অ্যাডমিন প্যানেল খুলতে ইমেইলটি একবার যাচাই করুন অথবা একই ইমেইল দিয়ে নিচের Google বাটনে সাইন ইন করুন।
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={verifyBusy}
                    onClick={() => void handleSendVerification()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#E5006D] text-white font-semibold rounded-lg hover:bg-[#C2005B] disabled:opacity-50 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>ভেরিফিকেশন ইমেইল পাঠান</span>
                  </button>
                  <button
                    type="button"
                    disabled={verifyBusy}
                    onClick={() => void handleCheckVerification()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#EAECEF] text-[#111111] font-semibold rounded-lg hover:bg-[#F8F8FA] disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>যাচাই হয়েছে — রিফ্রেশ করুন</span>
                  </button>
                </div>
                {verifyMessage && (
                  <p className="text-[11px] text-[#52525B] leading-relaxed">{verifyMessage}</p>
                )}
                <button
                  type="button"
                  onClick={() => void signOutAdmin()}
                  className="underline font-semibold text-[#52525B] hover:text-[#111111] cursor-pointer"
                >
                  সাইন আউট করুন
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <p>
                  আপনি বর্তমানে <strong>{user.email}</strong> হিসেবে সাইন ইন আছেন। শপ ম্যানেজমেন্ট ওয়ার্কস্পেসে প্রবেশের জন্য অনুমোদিত স্টোর অ্যাডমিন অ্যাকাউন্ট প্রয়োজন।
                </p>
                <button
                  type="button"
                  onClick={() => void signOutAdmin()}
                  className="underline font-semibold cursor-pointer"
                >
                  সাইন আউট করুন
                </button>
              </div>
            )
          )}

          <button
            type="button"
            disabled={authLoading}
            onClick={() => void handleGoogleLogin()}
            className="gsi-material-button"
          >
            <div className="gsi-material-button-content-wrapper">
              <div className="gsi-material-button-icon">
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  style={{ display: 'block' }}
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
              </div>
              <span className="gsi-material-button-contents">Sign in with Google</span>
            </div>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#EAECEF]" />
            <span className="px-3 text-xs text-[#52525B]">অথবা ইমেইল ও পাসওয়ার্ড</span>
            <div className="flex-grow border-t border-[#EAECEF]" />
          </div>

          <form onSubmit={handleEmailLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#111111] mb-1">
                ইমেইল ঠিকানা
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="আপনার ইমেইল লিখুন"
                className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111111] mb-1">
                পাসওয়ার্ড
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="পাসওয়ার্ড লিখুন"
                className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
              />
            </div>

            {authError && (
              <div className="space-y-2">
                <p className="text-xs text-red-600 leading-relaxed">{authError}</p>
                {authHelpVisible && (
                  <div className="p-3 rounded-lg bg-[#F8F8FA] border border-[#EAECEF] text-[11px] text-[#52525B] space-y-1.5">
                    <a
                      href="https://console.firebase.google.com/project/imposing-cacao-m5v9p/authentication/providers"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 font-semibold text-[#E5006D] hover:underline"
                    >
                      <span>Firebase Sign-in method (Email/Password চালু করুন)</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <a
                      href="https://console.firebase.google.com/project/imposing-cacao-m5v9p/authentication/users"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 font-semibold text-[#111111] hover:underline"
                    >
                      <span>Firebase Users (অ্যাডমিন অ্যাকাউন্ট তৈরি করুন)</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-[#E5006D] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {authLoading ? 'যাচাই হচ্ছে...' : 'লগইন করুন'}
            </button>
          </form>

          <button
            type="button"
            onClick={onBackToStore}
            className="w-full text-center text-xs font-medium text-[#52525B] hover:text-[#111111] cursor-pointer"
          >
            ← স্টোরফ্রন্টে ফিরে যান
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
    badgeGreen?: boolean;
  }> = [
    { id: 'overview', label: 'সারসংক্ষেপ', icon: LayoutDashboard },
    { id: 'products', label: 'পণ্যসমূহ', icon: Package, badge: products.length },
    { id: 'orders', label: 'অর্ডারসমূহ', icon: ShoppingBag, badge: pendingOrdersCount },
    {
      id: 'chats',
      label: 'ক্রেতা চ্যাট',
      icon: MessageCircle,
      badge: unreadChatsCount,
      badgeGreen: true,
    },
    { id: 'varieties_ads', label: 'ব্যানার, ট্যাগ ও ক্যাটাগরি', icon: Megaphone },
    { id: 'admins', label: 'অ্যাডমিন ও ইউজার', icon: ShieldCheck },
    { id: 'settings', label: 'শপ সেটিংস', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#F8F8FA] text-[#111111] flex flex-col">
      {/* Dedicated Separate Admin Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-[#EAECEF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={FESHORA_LOGO_URL}
              alt="FeshoraBD"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-[#EAECEF] shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-bold text-[#111111] truncate">
                  Feshora<span className="text-[#E5006D]">BD</span> স্টুডিও
                </span>
                <span className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-semibold bg-[#111111] text-white rounded">
                  অ্যাডমিন প্যানেল
                </span>
              </div>
              <p className="text-[11px] text-[#52525B] truncate hidden sm:block">
                {user.email} {accessToken ? '· Gmail ও Drive সংযুক্ত' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#111111] text-white rounded-lg hover:bg-[#E5006D] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>শপে ফিরুন</span>
            </button>

            <button
              type="button"
              onClick={() => void signOutAdmin()}
              aria-label="লগআউট"
              title="লগআউট"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#52525B] border border-[#EAECEF] rounded-lg hover:text-red-600 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">লগআউট</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Dedicated Admin Workspace */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Left Navigation Rail (Desktop Sidebar / Responsive Wrapped Bar with Zero Scrollbar) */}
        <aside className="lg:col-span-3 lg:sticky lg:top-20 bg-white border border-[#EAECEF] rounded-2xl p-2 sm:p-2.5">
          <nav
            aria-label="অ্যাডমিন নেভিগেশন"
            className="flex flex-wrap lg:flex-col gap-1.5"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center justify-between gap-2 px-2.5 sm:px-3.5 py-2 lg:py-2.5 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#111111] text-white'
                      : 'text-[#52525B] hover:bg-[#F8F8FA] hover:text-[#111111]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 sm:gap-2.5">
                    <Icon
                      className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                        active ? 'text-[#E5006D]' : 'text-[#52525B]'
                      }`}
                    />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-bold rounded-full tabular-nums ${
                        item.badgeGreen
                          ? 'bg-[#25D366] text-white'
                          : active
                          ? 'bg-[#E5006D] text-white'
                          : 'bg-[#FDF2F7] text-[#E5006D]'
                      }`}
                    >
                      {item.badge.toLocaleString('bn-BD')}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Workspace Content */}
        <div className="lg:col-span-9 space-y-5 sm:space-y-6 min-w-0">
          {statusNotice && (() => {
            const isError =
              statusNotice.includes('ব্যর্থ') ||
              statusNotice.includes('সমস্যা') ||
              statusNotice.includes('যায়নি') ||
              statusNotice.includes('অনুগ্রহ করে') ||
              statusNotice.includes('অন্তত') ||
              statusNotice.includes('প্রয়োজন');
            const isOrderAlert = statusNotice.startsWith('নতুন অর্ডার এসেছে');
            return (
              <div
                role="status"
                aria-live="polite"
                className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3 ${
                  isError
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : isOrderAlert
                    ? 'bg-[#FDF2F7] border-[#E5006D]/30 text-[#111111]'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0 font-medium">
                  {isError ? (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  ) : isOrderAlert ? (
                    <ShoppingBag className="w-4 h-4 text-[#E5006D] shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  <span className="truncate">{statusNotice}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setStatusNotice(null)}
                  aria-label="বার্তা বন্ধ করুন"
                  className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 cursor-pointer ${
                    isError
                      ? 'text-red-700 hover:text-red-900'
                      : isOrderAlert
                      ? 'text-[#E5006D]'
                      : 'text-emerald-700 hover:text-emerald-900'
                  }`}
                >
                  <span>বন্ধ</span>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })()}

          {/* TAB 0: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#111111]">
                  শপ সারসংক্ষেপ
                </h1>
                <p className="text-xs text-[#52525B] mt-0.5">
                  এক নজরে আপনার পণ্যের স্টক, অর্ডার, পেমেন্ট যাচাই ও ক্রেতাদের মেসেজ পরিচালনা করুন
                </p>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('products')}
                  className="text-left p-4 bg-white border border-[#EAECEF] rounded-2xl hover:border-[#E5006D] transition-colors cursor-pointer"
                >
                  <p className="text-xs text-[#52525B]">মোট পণ্য</p>
                  <p className="font-display text-2xl font-bold text-[#111111] mt-1 tabular-nums">
                    {products.length.toLocaleString('bn-BD')}
                  </p>
                  <p className="text-[11px] text-[#52525B] mt-1 tabular-nums">
                    স্টকে {inStockCount.toLocaleString('bn-BD')} · শেষ {outOfStockCount.toLocaleString('bn-BD')}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOrderStatusFilter('all');
                    setPaymentFilter('all');
                    setActiveTab('orders');
                  }}
                  className="text-left p-4 bg-white border border-[#EAECEF] rounded-2xl hover:border-[#E5006D] transition-colors cursor-pointer"
                >
                  <p className="text-xs text-[#52525B]">অপেক্ষমান অর্ডার</p>
                  <p className="font-display text-2xl font-bold text-[#E5006D] mt-1 tabular-nums">
                    {pendingOrdersCount.toLocaleString('bn-BD')}
                  </p>
                  <p className="text-[11px] text-[#52525B] mt-1">
                    মোট {orders.length.toLocaleString('bn-BD')}টি অর্ডার
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOrderStatusFilter('all');
                    setPaymentFilter('submitted');
                    setActiveTab('orders');
                  }}
                  className="text-left p-4 bg-white border border-[#EAECEF] rounded-2xl hover:border-blue-500 transition-colors cursor-pointer"
                >
                  <p className="text-xs text-[#52525B]">TrxID রিভিউ বাকি</p>
                  <p className="font-display text-2xl font-bold text-blue-600 mt-1 tabular-nums">
                    {submittedPaymentsCount.toLocaleString('bn-BD')}
                  </p>
                  <p className="text-[11px] text-blue-600 mt-1 font-medium">
                    পেমেন্ট যাচাই করুন →
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('chats')}
                  className="text-left p-4 bg-white border border-[#EAECEF] rounded-2xl hover:border-[#00A884] transition-colors cursor-pointer"
                >
                  <p className="text-xs text-[#52525B]">অপঠিত চ্যাট</p>
                  <p className="font-display text-2xl font-bold text-[#00A884] mt-1 tabular-nums">
                    {unreadChatsCount.toLocaleString('bn-BD')}
                  </p>
                  <p className="text-[11px] text-[#00A884] mt-1 font-medium">
                    ইনবক্স খুলুন →
                  </p>
                </button>

                <div className="p-4 bg-white border border-[#EAECEF] rounded-2xl col-span-2 md:col-span-1">
                  <p className="text-xs text-[#52525B]">মোট অর্ডার মূল্য</p>
                  <p className="font-display text-2xl font-bold text-[#111111] mt-1 tabular-nums">
                    ৳ {totalSalesAmount.toLocaleString('bn-BD')}
                  </p>
                  <p className="text-[11px] text-[#52525B] mt-1">সক্রিয় অর্ডারসমূহ</p>
                </div>
              </div>

              {/* Quick Split: Recent Orders + Recent Chats */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#EAECEF] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-[#111111]">
                      সাম্প্রতিক অর্ডার
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="text-xs font-semibold text-[#E5006D] hover:underline cursor-pointer"
                    >
                      সব দেখুন
                    </button>
                  </div>
                  {orders.length === 0 ? (
                    <p className="text-xs text-[#52525B] py-6 text-center">
                      এখনো কোনো অর্ডার আসেনি।
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {orders.slice(0, 4).map((o) => (
                        <div
                          key={o.id}
                          className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F8F8FA] border border-[#EAECEF]"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#111111] truncate">
                              {o.customerName}{' '}
                              <span className="text-xs font-normal text-[#52525B] tabular-nums">
                                ({o.orderNumber})
                              </span>
                            </p>
                            <p className="text-xs text-[#52525B] truncate">
                              {o.phone} · {STATUS_LABELS[o.status]}
                            </p>
                          </div>
                          <span className="text-sm font-bold text-[#E5006D] tabular-nums shrink-0">
                            ৳ {o.totalPrice.toLocaleString('bn-BD')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-[#EAECEF] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-[#111111]">
                      সাম্প্রতিক ক্রেতা মেসেজ
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('chats')}
                      className="text-xs font-semibold text-[#00A884] hover:underline cursor-pointer"
                    >
                      চ্যাট ইনবক্স →
                    </button>
                  </div>
                  {chatThreads.length === 0 ? (
                    <p className="text-xs text-[#52525B] py-6 text-center">
                      এখনো কোনো মেসেজ আসেনি।
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {chatThreads.slice(0, 4).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setActiveTab('chats')}
                          className="w-full text-left flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F8F8FA] border border-[#EAECEF] hover:border-[#00A884] transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#111111] truncate">
                              {t.customerName}
                            </p>
                            <p className="text-xs text-[#52525B] truncate">{t.lastMessage}</p>
                          </div>
                          {t.unreadByAdmin && (
                            <span className="px-2 py-0.5 text-[10px] font-bold bg-[#25D366] text-white rounded-full shrink-0">
                              নতুন
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 1: PRODUCTS */}
          {activeTab === 'products' && (
            <div className="space-y-4">
              {/* Top Product Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setProductStockFilter('all');
                    productListRef.current?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="text-left p-3.5 bg-white border border-[#EAECEF] rounded-2xl hover:border-[#E5006D] transition-colors cursor-pointer"
                >
                  <p className="text-[11px] text-[#52525B]">মোট পণ্য</p>
                  <p className="font-display text-xl font-bold text-[#111111] tabular-nums mt-0.5">
                    {products.length.toLocaleString('bn-BD')}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProductStockFilter('in_stock');
                    productListRef.current?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="text-left p-3.5 bg-white border border-[#EAECEF] rounded-2xl hover:border-emerald-500 transition-colors cursor-pointer"
                >
                  <p className="text-[11px] text-[#52525B]">স্টকে আছে</p>
                  <p className="font-display text-xl font-bold text-emerald-600 tabular-nums mt-0.5">
                    {inStockCount.toLocaleString('bn-BD')}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProductStockFilter('out_of_stock');
                    productListRef.current?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="text-left p-3.5 bg-white border border-[#EAECEF] rounded-2xl hover:border-amber-500 transition-colors cursor-pointer"
                >
                  <p className="text-[11px] text-[#52525B]">স্টক শেষ</p>
                  <p className="font-display text-xl font-bold text-amber-600 tabular-nums mt-0.5">
                    {outOfStockCount.toLocaleString('bn-BD')}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => productListRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  className="text-left p-3.5 bg-white border border-[#EAECEF] rounded-2xl hover:border-[#111111] transition-colors cursor-pointer"
                >
                  <p className="text-[11px] text-[#52525B]">নতুন পণ্য</p>
                  <p className="font-display text-xl font-bold text-[#E5006D] tabular-nums mt-0.5">
                    {newProductsCount.toLocaleString('bn-BD')}
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Add/Edit Product Form */}
                <form
                  onSubmit={handleSaveProduct}
                  className={`lg:col-span-6 bg-white rounded-2xl p-4 sm:p-5 space-y-4 border transition-colors ${
                    editingProductId
                      ? 'border-[#E5006D] ring-2 ring-[#E5006D]/15'
                      : 'border-[#EAECEF]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EAECEF]">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#111111]">
                        {editingProductId ? 'পণ্য এডিট করুন' : 'নতুন পণ্য যোগ করুন'}
                      </h2>
                      <p className="text-[11px] text-[#52525B]">
                        তথ্য পূরণ করে সরাসরি শপে প্রকাশ করুন
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          productListRef.current?.scrollIntoView({ behavior: 'smooth' })
                        }
                        className="lg:hidden px-2.5 py-1 text-xs font-medium bg-[#F8F8FA] border border-[#EAECEF] rounded-lg text-[#111111] cursor-pointer"
                      >
                        তালিকা ({products.length.toLocaleString('bn-BD')})
                      </button>
                      {editingProductId && (
                        <button
                          type="button"
                          onClick={resetProductForm}
                          className="text-xs text-[#E5006D] font-semibold cursor-pointer"
                        >
                          বাতিল
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#111111] mb-1">
                      পণ্যের নাম *
                    </label>
                    <input
                      type="text"
                      required
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      placeholder="যেমন: রোজ ম্যাজেন্টা জামদানি শাড়ি"
                      className="w-full px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:bg-white focus:border-[#E5006D]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#111111] mb-1">
                        দাম (৳) *
                      </label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={prodPrice}
                        onChange={(e) => setProdPrice(e.target.value)}
                        placeholder="2500"
                        className="w-full px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg tabular-nums focus:outline-none focus:bg-white focus:border-[#E5006D]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-[#111111]">
                          ক্যাটাগরি / ভ্যারাইটি *
                        </label>
                        {varieties.length === 0 && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('varieties_ads')}
                            className="text-[10px] font-semibold text-[#E5006D] hover:underline cursor-pointer"
                          >
                            + যোগ করুন
                          </button>
                        )}
                      </div>
                      <select
                        value={prodVariety}
                        onChange={(e) => {
                          const next = e.target.value;
                          setProdVariety(next);
                          if (isCosmeticsVariety(next)) {
                            setColorPaletteTab('cosmetics');
                          }
                        }}
                        className="w-full px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:bg-white focus:border-[#E5006D]"
                      >
                        {availableVarietyNames.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#111111] mb-1">
                      বিজ্ঞাপন ট্যাগলাইন (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={prodTagline}
                      onChange={(e) => setProdTagline(e.target.value)}
                      placeholder="যেমন: সীমিত স্টক / ঈদ কালেকশন"
                      className="w-full px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:bg-white focus:border-[#E5006D]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#111111] mb-1">
                      পণ্যের বিবরণ *
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={prodDesc}
                      onChange={(e) => setProdDesc(e.target.value)}
                      placeholder={
                        isCosmeticsVariety(prodVariety)
                          ? 'ব্র্যান্ড, ওজন/ml, শেড, স্কিন টাইপ ও ব্যবহারবিধি লিখুন...'
                          : 'কাপড়, সাইজ, ডিজাইন ও মান সম্পর্কে লিখুন...'
                      }
                      className="w-full px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:bg-white focus:border-[#E5006D]"
                    />
                  </div>

                  {/* Photos Upload / Drive / URL */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#111111]">
                      পণ্যের ছবি (সর্বোচ্চ ৬টি) *
                    </label>

                    <div className="flex flex-wrap gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#F8F8FA] border border-[#EAECEF] rounded-lg hover:border-[#E5006D] cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#E5006D]" />
                        <span>{uploadingImage ? 'আপলোড হচ্ছে...' : 'ছবি আপলোড'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          className="hidden"
                          disabled={uploadingImage}
                          onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                            const files = Array.from(e.target.files || []).slice(0, 6);
                            for (const file of files) {
                              await uploadLocalFile(file, (url) =>
                                setProdImages((prev) => [...prev, url].slice(0, 6))
                              );
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>

                      {accessToken && (
                        <button
                          type="button"
                          onClick={() => void openDrivePicker('product')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#F8F8FA] border border-[#EAECEF] rounded-lg hover:border-[#E5006D] cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-[#E5006D]" />
                          <span>Google Drive</span>
                        </button>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={imageUrlInput}
                        onChange={(e) => setImageUrlInput(e.target.value)}
                        placeholder="অথবা ছবির লিংক পেস্ট করুন..."
                        className="flex-1 px-3 py-2 text-xs bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const url = imageUrlInput.trim();
                          if (url) {
                            setProdImages((prev) => [...prev, url].slice(0, 6));
                            setImageUrlInput('');
                          }
                        }}
                        className="px-3 py-2 text-xs font-medium bg-[#111111] text-white rounded-lg cursor-pointer"
                      >
                        যোগ
                      </button>
                    </div>

                    {prodImages.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex flex-wrap gap-2">
                          {prodImages.map((img, idx) => (
                            <div
                              key={`${img}-${idx}`}
                              className={`relative w-18 h-18 rounded-xl overflow-hidden bg-white border-2 ${
                                idx === 0 ? 'border-[#E5006D]' : 'border-[#EAECEF]'
                              }`}
                            >
                              <img
                                src={img}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setProdImages((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label="ছবি সরান"
                                className="absolute top-0.5 right-0.5 bg-black/75 text-white rounded-full w-4.5 h-4.5 text-[10px] flex items-center justify-center cursor-pointer hover:bg-red-600"
                              >
                                ×
                              </button>
                              {idx === 0 ? (
                                <span className="absolute bottom-0 inset-x-0 bg-[#E5006D]/90 text-white text-[9px] font-bold text-center py-0.5">
                                  মূল ছবি
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setProdImages((prev) => {
                                      const next = [...prev];
                                      const [picked] = next.splice(idx, 1);
                                      return [picked, ...next];
                                    })
                                  }
                                  title="মূল ছবি হিসেবে সেট করুন"
                                  className="absolute bottom-0 inset-x-0 bg-black/70 hover:bg-[#E5006D] text-white text-[9px] font-medium text-center py-0.5 inline-flex items-center justify-center gap-0.5 cursor-pointer"
                                >
                                  <Star className="w-2.5 h-2.5" />
                                  <span>মূল</span>
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                        {prodImages.length > 1 && (
                          <p className="text-[10px] text-[#52525B]">
                            যেকোনো ছবির নিচে “মূল” বাটনে ক্লিক করলে সেটি শপের প্রধান ছবি হবে।
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Product Colors / Cosmetics Shades & Multicolor */}
                  <div className="space-y-2.5 p-3 rounded-xl bg-[#F8F8FA] border border-[#EAECEF]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-semibold text-[#111111]">
                        {isCosmeticsVariety(prodVariety)
                          ? 'কসমেটিকস শেড / রঙের অপশন (মাল্টিকালার সহ) *'
                          : 'রঙের অপশন (মাল্টিকালার সহ, সর্বোচ্চ ২০টি) *'}
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setProdColors((prev) => {
                              const exists = prev.some(
                                (c) =>
                                  c.name.toLowerCase() === MULTICOLOR_OPTION.name.toLowerCase() ||
                                  c.hex === 'multicolor'
                              );
                              if (exists) return prev;
                              return [...prev, { ...MULTICOLOR_OPTION }].slice(0, 20);
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-white border border-[#EAECEF] hover:border-[#E5006D] rounded-lg text-[#111111] cursor-pointer"
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-black/15"
                            style={getColorSwatchStyle('multicolor')}
                          />
                          <span>+ মাল্টিকালার</span>
                        </button>
                        {prodColors.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setProdColors([])}
                            className="text-[11px] font-medium text-red-600 hover:underline cursor-pointer"
                          >
                            সব বাদ
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quick Preset Tabs: Fashion / Cosmetics Shades */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setColorPaletteTab('fashion')}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                            colorPaletteTab === 'fashion'
                              ? 'bg-[#111111] text-white'
                              : 'bg-white text-[#52525B] border border-[#EAECEF]'
                          }`}
                        >
                          ফ্যাশন ও মাল্টিকালার
                        </button>
                        <button
                          type="button"
                          onClick={() => setColorPaletteTab('cosmetics')}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                            colorPaletteTab === 'cosmetics'
                              ? 'bg-[#E5006D] text-white'
                              : 'bg-white text-[#52525B] border border-[#EAECEF]'
                          }`}
                        >
                          কসমেটিকস শেড
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {(colorPaletteTab === 'cosmetics'
                          ? COSMETICS_SHADE_PRESETS
                          : FASHION_COLOR_PRESETS
                        ).map((preset) => {
                          const selected = prodColors.some(
                            (c) => c.name.toLowerCase() === preset.name.toLowerCase()
                          );
                          return (
                            <button
                              key={preset.name}
                              type="button"
                              onClick={() => {
                                setProdColors((prev) => {
                                  if (selected) {
                                    return prev.filter(
                                      (c) => c.name.toLowerCase() !== preset.name.toLowerCase()
                                    );
                                  }
                                  return [...prev, { name: preset.name, hex: preset.hex }].slice(
                                    0,
                                    20
                                  );
                                });
                              }}
                              className={`inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-[#FDF2F7] border-[#E5006D] text-[#111111]'
                                  : 'bg-white border-[#EAECEF] text-[#52525B] hover:border-[#111111]/40'
                              }`}
                            >
                              <span
                                className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                                style={getColorSwatchStyle(preset.hex, preset.name)}
                              />
                              <span>{preset.name}</span>
                              {selected && <Check className="w-3 h-3 text-[#E5006D]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Custom Color / Shade Adder */}
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="color"
                        value={newColorHex}
                        onChange={(e) => setNewColorHex(e.target.value)}
                        aria-label="কাস্টম রঙ বাছাই করুন"
                        className="w-9 h-9 p-0.5 border border-[#EAECEF] rounded-lg bg-white cursor-pointer shrink-0"
                      />
                      <input
                        type="text"
                        value={newColorName}
                        onChange={(e) => setNewColorName(e.target.value)}
                        placeholder={
                          isCosmeticsVariety(prodVariety)
                            ? 'কাস্টম শেড (যেমন: শেড ০৪ / মভ রোজ)'
                            : 'কাস্টম রঙের নাম (যেমন: মেরুন)'
                        }
                        className="flex-1 px-3 py-2 text-xs bg-white border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (newColorName.trim()) {
                            setProdColors((prev) =>
                              [...prev, { name: newColorName.trim(), hex: newColorHex }].slice(
                                0,
                                20
                              )
                            );
                            setNewColorName('');
                          }
                        }}
                        className="px-3 py-2 text-xs font-medium bg-[#111111] text-white rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        {isCosmeticsVariety(prodVariety) ? 'শেড যোগ' : 'রঙ যোগ'}
                      </button>
                    </div>

                    {/* Selected Swatches */}
                    {prodColors.length > 0 && (
                      <div className="pt-1 space-y-1">
                        <p className="text-[10px] font-semibold text-[#52525B] tabular-nums">
                          নির্বাচিত ({prodColors.length.toLocaleString('bn-BD')}/২০):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {prodColors.map((c, idx) => (
                            <span
                              key={`${c.name}-${idx}`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-white border border-[#EAECEF] rounded-md"
                            >
                              <span
                                className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                                style={getColorSwatchStyle(c.hex, c.name)}
                              />
                              <span>{c.name}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setProdColors((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label={`${c.name} সরান`}
                                className="text-[#52525B] hover:text-red-600 cursor-pointer"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs font-medium text-[#111111] pt-1">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prodIsNew}
                        onChange={(e) => setProdIsNew(e.target.checked)}
                      />
                      <span>নতুন পণ্য</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prodIsFeatured}
                        onChange={(e) => setProdIsFeatured(e.target.checked)}
                      />
                      <span>শীর্ষ বিজ্ঞাপনে দেখান</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prodInStock}
                        onChange={(e) => setProdInStock(e.target.checked)}
                      />
                      <span>স্টকে আছে</span>
                    </label>
                  </div>

                  {/* Live Storefront Card Preview */}
                  {(prodName.trim() || prodImages.length > 0 || prodPrice) && (
                    <div className="p-3 rounded-xl bg-[#F8F8FA] border border-[#EAECEF] space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#52525B]">
                        <Eye className="w-3.5 h-3.5 text-[#E5006D]" />
                        <span>শপে যেমন দেখাবে (লাইভ প্রিভিউ)</span>
                      </div>
                      <div className="flex items-center gap-3 bg-white border border-[#EAECEF] rounded-xl p-2.5">
                        <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#F8F8FA] border border-[#EAECEF] shrink-0 flex items-center justify-center">
                          {prodImages[0] ? (
                            <img
                              src={prodImages[0]}
                              alt="প্রিভিউ"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package className="w-5 h-5 text-[#A1A1AA]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-semibold text-[#52525B]">
                              {prodVariety}
                            </span>
                            {prodIsNew && (
                              <span className="text-[10px] font-bold text-[#E5006D] bg-[#FDF2F7] px-1.5 py-0.5 rounded">
                                নতুন
                              </span>
                            )}
                            {!prodInStock && (
                              <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                স্টক শেষ
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-[#111111] truncate">
                            {prodName.trim() || 'পণ্যের নাম এখানে দেখাবে'}
                          </p>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#E5006D] tabular-nums">
                              ৳ {Number(prodPrice || 0).toLocaleString('bn-BD')}
                            </span>
                            {prodTagline.trim() && (
                              <span className="text-[10px] text-[#52525B] truncate">
                                · {prodTagline.trim()}
                              </span>
                            )}
                          </div>
                          {prodColors.length > 0 && (
                            <div className="flex items-center gap-1 pt-0.5">
                              {prodColors.slice(0, 6).map((c, idx) => (
                                <span
                                  key={`${c.name}-${idx}`}
                                  title={c.name}
                                  className="w-3 h-3 rounded-full border border-black/15"
                                  style={getColorSwatchStyle(c.hex, c.name)}
                                />
                              ))}
                              {prodColors.length > 6 && (
                                <span className="text-[10px] text-[#52525B] tabular-nums">
                                  +{(prodColors.length - 6).toLocaleString('bn-BD')}
                                </span>
                              )}
                              {productHasMulticolor(prodColors) && (
                                <span className="text-[9px] font-semibold text-[#E5006D] ml-1">
                                  মাল্টিকালার
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingProduct}
                    className="w-full py-3 text-sm font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {savingProduct
                      ? 'সংরক্ষণ হচ্ছে...'
                      : editingProductId
                      ? 'পণ্য আপডেট করুন'
                      : 'পণ্য প্রকাশ করুন'}
                  </button>
                </form>

                {/* Existing Products List */}
                <div
                  ref={productListRef}
                  className="lg:col-span-6 bg-white border border-[#EAECEF] rounded-2xl p-4 sm:p-5 space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-lg font-bold text-[#111111]">
                        বর্তমান পণ্য তালিকা ({filteredProducts.length.toLocaleString('bn-BD')})
                      </h2>
                      {(productSearch ||
                        productCategoryFilter !== 'all' ||
                        productStockFilter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setProductSearch('');
                            setProductCategoryFilter('all');
                            setProductStockFilter('all');
                          }}
                          className="text-xs font-semibold text-[#E5006D] hover:underline cursor-pointer"
                        >
                          ফিল্টার রিসেট
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="relative sm:col-span-6">
                        <Search className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={productSearch}
                          onChange={(e) => setProductSearch(e.target.value)}
                          placeholder="নাম বা ট্যাগ খুঁজুন..."
                          className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                        />
                      </div>
                      <select
                        value={productCategoryFilter}
                        onChange={(e) => setProductCategoryFilter(e.target.value)}
                        aria-label="ক্যাটাগরি ফিল্টার"
                        className="sm:col-span-3 px-2 py-1.5 text-xs bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                      >
                        <option value="all">সব ক্যাটাগরি</option>
                        {availableVarietyNames.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={productStockFilter}
                        onChange={(e) =>
                          setProductStockFilter(
                            e.target.value as 'all' | 'in_stock' | 'out_of_stock'
                          )
                        }
                        aria-label="স্টক ফিল্টার"
                        className="sm:col-span-3 px-2 py-1.5 text-xs bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                      >
                        <option value="all">সব স্টক</option>
                        <option value="in_stock">স্টকে আছে</option>
                        <option value="out_of_stock">স্টক শেষ</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2.5 max-h-[720px] overflow-y-auto pr-1">
                    {filteredProducts.length === 0 ? (
                      <div className="p-8 text-center rounded-xl bg-[#F8F8FA] border border-[#EAECEF] text-sm text-[#52525B]">
                        {products.length === 0
                          ? 'এখনো কোনো পণ্য নেই। ফর্ম থেকে নতুন পণ্য যোগ করুন।'
                          : 'ফিল্টার অনুযায়ী কোনো পণ্য পাওয়া যায়নি।'}
                      </div>
                    ) : (
                      filteredProducts.map((product) => (
                        <div
                          key={product.id}
                          className={`p-3 rounded-xl border space-y-2.5 transition-colors ${
                            editingProductId === product.id
                              ? 'bg-[#FDF2F7]/60 border-[#E5006D]'
                              : 'bg-[#F8F8FA] border-[#EAECEF]'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="w-16 h-16 rounded-lg overflow-hidden bg-white border border-[#EAECEF] shrink-0">
                              {product.images[0] ? (
                                <img
                                  src={product.images[0]}
                                  alt={product.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[#A1A1AA]">
                                  <Package className="w-5 h-5" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="text-sm font-semibold text-[#111111] leading-snug line-clamp-2">
                                {product.name}
                              </p>
                              <p className="text-xs text-[#52525B] tabular-nums">
                                {product.variety} ·{' '}
                                <span className="font-semibold text-[#E5006D]">
                                  ৳ {product.price.toLocaleString('bn-BD')}
                                </span>{' '}
                                · {product.colors.length.toLocaleString('bn-BD')}টি{' '}
                                {isCosmeticsVariety(product.variety) ? 'শেড' : 'রঙ'}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                                    product.inStock
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                                  }`}
                                >
                                  {product.inStock ? 'স্টকে আছে' : 'স্টক শেষ'}
                                </span>
                                {productHasMulticolor(product.colors) && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold bg-[#FDF2F7] text-[#E5006D] rounded">
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-black/15"
                                      style={getColorSwatchStyle('multicolor')}
                                    />
                                    <span>মাল্টিকালার</span>
                                  </span>
                                )}
                                {product.isNew && (
                                  <span className="px-2 py-0.5 text-[10px] font-bold bg-[#FDF2F7] text-[#E5006D] rounded">
                                    নতুন
                                  </span>
                                )}
                                {product.isFeatured && (
                                  <span className="px-2 py-0.5 text-[10px] font-bold bg-[#111111] text-white rounded">
                                    শীর্ষ
                                  </span>
                                )}
                              </div>
                              {product.colors.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                  {product.colors.slice(0, 8).map((c, idx) => (
                                    <span
                                      key={`${c.name}-${idx}`}
                                      title={c.name}
                                      className="w-3 h-3 rounded-full border border-black/15"
                                      style={getColorSwatchStyle(c.hex, c.name)}
                                    />
                                  ))}
                                  {product.colors.length > 8 && (
                                    <span className="text-[10px] text-[#52525B] tabular-nums">
                                      +{(product.colors.length - 8).toLocaleString('bn-BD')}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EAECEF]">
                            <button
                              type="button"
                              disabled={togglingStockId === product.id}
                              onClick={() => void handleToggleProductStock(product)}
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                                product.inStock
                                  ? 'bg-white text-amber-700 border-amber-200 hover:bg-amber-50'
                                  : 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                              }`}
                            >
                              {togglingStockId === product.id
                                ? 'আপডেট...'
                                : product.inStock
                                ? 'স্টক শেষ করুন'
                                : 'স্টক চালু করুন'}
                            </button>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => duplicateProduct(product)}
                                aria-label="পণ্য কপি করুন"
                                title="কপি করে নতুন পণ্য তৈরি করুন"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-white text-[#52525B] hover:border-[#111111] hover:text-[#111111] border border-[#EAECEF] rounded-lg transition-colors cursor-pointer"
                              >
                                <CopyPlus className="w-3.5 h-3.5" />
                                <span>কপি</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditProduct(product)}
                                aria-label="পণ্য এডিট করুন"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-white text-[#111111] hover:border-[#E5006D] hover:text-[#E5006D] border border-[#EAECEF] rounded-lg transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>এডিট</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    title: 'পণ্যটি মুছে ফেলতে চান?',
                                    description: `"${product.name}" শপ থেকে স্থায়ীভাবে মুছে যাবে।`,
                                    confirmLabel: 'মুছে ফেলুন',
                                    onConfirm: async () => {
                                      await deleteDoc(doc(db, 'products', product.id));
                                      if (editingProductId === product.id) {
                                        resetProductForm();
                                      }
                                      await onRefreshCatalog();
                                      setStatusNotice('পণ্যটি মুছে ফেলা হয়েছে।');
                                    },
                                  })
                                }
                                aria-label="পণ্য ডিলিট করুন"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-red-50 text-red-600 hover:bg-red-600 hover:text-white border border-red-200 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>ডিলিট</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ORDERS */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              {/* Orders KPI Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-white border border-[#EAECEF] rounded-2xl p-3.5">
                  <p className="text-[11px] text-[#52525B]">মোট অর্ডার</p>
                  <p className="text-xl font-bold text-[#111111] tabular-nums mt-0.5">
                    {orders.length.toLocaleString('bn-BD')}
                  </p>
                </div>
                <div className="bg-white border border-[#EAECEF] rounded-2xl p-3.5">
                  <p className="text-[11px] text-[#52525B]">TrxID জমা (রিভিউ)</p>
                  <p className="text-xl font-bold text-blue-600 tabular-nums mt-0.5">
                    {submittedPaymentsCount.toLocaleString('bn-BD')}
                  </p>
                </div>
                <div className="bg-white border border-[#EAECEF] rounded-2xl p-3.5">
                  <p className="text-[11px] text-[#52525B]">অপেক্ষমান</p>
                  <p className="text-xl font-bold text-amber-600 tabular-nums mt-0.5">
                    {pendingOrdersCount.toLocaleString('bn-BD')}
                  </p>
                </div>
                <div className="bg-white border border-[#EAECEF] rounded-2xl p-3.5">
                  <p className="text-[11px] text-[#52525B]">নিশ্চিতকৃত</p>
                  <p className="text-xl font-bold text-indigo-600 tabular-nums mt-0.5">
                    {confirmedOrdersCount.toLocaleString('bn-BD')}
                  </p>
                </div>
                <div className="bg-white border border-[#EAECEF] rounded-2xl p-3.5">
                  <p className="text-[11px] text-[#52525B]">ডেলিভারি সম্পন্ন</p>
                  <p className="text-xl font-bold text-emerald-600 tabular-nums mt-0.5">
                    {deliveredOrdersCount.toLocaleString('bn-BD')}
                  </p>
                </div>
                <div className="bg-white border border-[#EAECEF] rounded-2xl p-3.5">
                  <p className="text-[11px] text-[#52525B]">মোট বিক্রি</p>
                  <p className="text-xl font-bold text-[#E5006D] tabular-nums mt-0.5">
                    ৳ {totalSalesAmount.toLocaleString('bn-BD')}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-[#EAECEF] rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#111111]">
                      অর্ডার ও পিকআপ বুকিং ({filteredOrders.length.toLocaleString('bn-BD')})
                    </h2>
                    <p className="text-[11px] text-[#52525B] mt-0.5">
                      সকল অর্ডার ও পার্সেল OTP ইমেইল প্রাপক:{' '}
                      <span className="font-semibold text-[#111111]">
                        {ORDER_NOTIFICATION_EMAIL}
                      </span>
                    </p>
                  </div>
                  <div className="relative sm:w-72">
                    <Search className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="অর্ডার, OTP, TrxID, নাম বা ফোন..."
                      className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['all', 'সবগুলো'],
                          ['pending', 'অপেক্ষমান'],
                          ['confirmed', 'নিশ্চিতকৃত'],
                          ['delivered', 'ডেলিভারি সম্পন্ন'],
                          ['cancelled', 'বাতিল'],
                        ] as Array<['all' | OrderStatus, string]>
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setOrderStatusFilter(val)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
                            orderStatusFilter === val
                              ? 'bg-[#111111] text-white'
                              : 'bg-[#F8F8FA] text-[#52525B] border border-[#EAECEF] hover:text-[#111111]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['all', 'সব ধরন'],
                          ['home_delivery', 'হোম ডেলিভারি'],
                          ['pickup', 'পিকআপ বুকিং'],
                        ] as Array<['all' | 'home_delivery' | 'pickup', string]>
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setOrderTypeFilter(val)}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
                            orderTypeFilter === val
                              ? 'bg-[#E5006D] text-white'
                              : 'bg-[#FDF2F7] text-[#E5006D] border border-[#E5006D]/20'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Payment Verification Filter Strip */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#EAECEF]">
                    <span className="text-[11px] font-semibold text-[#52525B] mr-1 inline-flex items-center gap-1">
                      <Wallet className="w-3.5 h-3.5 text-[#E5006D]" />
                      পেমেন্ট:
                    </span>
                    {(
                      [
                        ['all', 'সব পেমেন্ট'],
                        ['pending', 'অপেক্ষমান'],
                        ['submitted', 'TrxID জমা'],
                        ['verified', 'যাচাইকৃত'],
                        ['rejected', 'পুনরায় চান'],
                      ] as Array<['all' | PaymentStatus, string]>
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setPaymentFilter(val)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg cursor-pointer transition-colors border ${
                          paymentFilter === val
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white text-[#52525B] border-[#EAECEF] hover:border-emerald-600'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="p-10 text-center border border-[#EAECEF] rounded-2xl bg-white text-sm text-[#52525B]">
                  এই তালিকায় কোনো অর্ডার পাওয়া যায়নি।
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredOrders.map((order) => (
                    <div
                      key={order.id}
                      className="border border-[#EAECEF] rounded-2xl bg-white p-5 space-y-4"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 pb-3 border-b border-[#EAECEF]">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
                            <span className="font-bold text-[#111111] tabular-nums">
                              {order.orderNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#E5006D] font-medium inline-flex items-center gap-1">
                              {order.orderType === 'pickup' ? (
                                <Store className="w-3.5 h-3.5" />
                              ) : (
                                <Truck className="w-3.5 h-3.5" />
                              )}
                              {order.orderType === 'pickup'
                                ? 'পিকআপ বুকিং'
                                : 'হোম ডেলিভারি'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-medium ${
                                order.userId ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {order.userId ? 'নিবন্ধিত অ্যাকাউন্ট' : 'গেস্ট অর্ডার'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <p className="text-base font-semibold text-[#111111]">
                              {order.customerName}
                            </p>
                            <a
                              href={`tel:${order.phone}`}
                              className="inline-flex items-center gap-1 text-sm font-semibold text-[#E5006D] hover:underline tabular-nums"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>{order.phone}</span>
                            </a>
                          </div>

                          <p className="text-xs text-[#52525B]">
                            {order.location} · {order.address}
                          </p>
                          {order.notes && (
                            <p className="text-xs text-[#111111] bg-[#F8F8FA] border border-[#EAECEF] rounded-lg px-2.5 py-1.5 inline-block mt-1">
                              নোট: {order.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            value={order.status}
                            aria-label="অর্ডারের অবস্থা পরিবর্তন"
                            onChange={async (e) => {
                              const nextStatus = e.target.value as OrderStatus;
                              try {
                                await updateDoc(doc(db, 'orders', order.id), {
                                  status: nextStatus,
                                });
                              } catch (err) {
                                handleFirestoreError(
                                  err,
                                  OperationType.UPDATE,
                                  `orders/${order.id}`
                                );
                              }
                            }}
                            className="px-3 py-1.5 text-xs font-semibold bg-[#F8F8FA] border border-[#EAECEF] rounded-lg"
                          >
                            {(Object.keys(STATUS_LABELS) as OrderStatus[]).map((st) => (
                              <option key={st} value={st}>
                                {STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => void handleCopyOrderSummary(order)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#F8F8FA] text-[#111111] border border-[#EAECEF] rounded-lg hover:border-[#111111] transition-colors cursor-pointer"
                          >
                            {copiedOrderSummaryId === order.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span>কপি হয়েছে</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>বিবরণ কপি</span>
                              </>
                            )}
                          </button>

                          {accessToken && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  title: 'Gmail দিয়ে অর্ডার ও OTP ইমেইল পাঠান?',
                                  description: `অর্ডার ${order.orderNumber} (${order.customerName})-এর বিস্তারিত ও পার্সেল OTP ${ORDER_NOTIFICATION_EMAIL}-এ পাঠানো হবে।`,
                                  confirmLabel: 'ইমেইল পাঠান',
                                  onConfirm: async () => {
                                    await sendOrderEmailViaGmail(
                                      accessToken,
                                      order,
                                      settings.pickupAddress
                                    );
                                    await updateDoc(doc(db, 'orders', order.id), {
                                      emailSent: true,
                                    });
                                    setStatusNotice(
                                      `Gmail দিয়ে ${order.orderNumber} পাঠানো হয়েছে (${ORDER_NOTIFICATION_EMAIL})।`
                                    );
                                  },
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#FDF2F7] text-[#E5006D] border border-[#E5006D]/25 rounded-lg hover:bg-[#E5006D] hover:text-white transition-colors cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Gmail</span>
                            </button>
                          )}

                          <a
                            href={buildOrderMailtoHref(order)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white text-[#111111] border border-[#EAECEF] rounded-lg hover:border-[#E5006D] hover:text-[#E5006D] transition-colors"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>মেইল</span>
                          </a>

                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: 'অর্ডার স্থায়ীভাবে মুছে ফেলবেন?',
                                description: `অর্ডার ${order.orderNumber} (${order.customerName}) ড্যাশবোর্ড থেকে স্থায়ীভাবে ডিলিট হয়ে যাবে। এই কাজটি আর ফিরিয়ে আনা যাবে না।`,
                                confirmLabel: 'ডিলিট করুন',
                                onConfirm: async () => {
                                  await deleteDoc(doc(db, 'orders', order.id));
                                  setStatusNotice(
                                    `অর্ডার ${order.orderNumber} স্থায়ীভাবে মুছে ফেলা হয়েছে।`
                                  );
                                },
                              })
                            }
                            aria-label="অর্ডার ডিলিট করুন"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-red-50 text-red-600 border border-red-200 rounded-lg hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>ডিলিট</span>
                          </button>
                        </div>
                      </div>

                      {/* Parcel OTP Box */}
                      {order.parcelOtp && (
                        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#FDF2F7] border border-[#E5006D]/25">
                          <div className="flex items-center gap-2.5">
                            <KeyRound className="w-4 h-4 text-[#E5006D] shrink-0" />
                            <div>
                              <p className="text-[11px] font-medium text-[#52525B]">
                                পার্সেল ডেলিভারি OTP
                              </p>
                              <p className="text-base font-bold tracking-[0.22em] text-[#E5006D] tabular-nums">
                                {order.parcelOtp}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyOrderOtp(order.id, order.parcelOtp!)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-[#E5006D]/25 text-[#111111] rounded-lg hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
                            >
                              {copiedOrderOtpId === order.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>OTP কপি</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>OTP কপি</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await updateDoc(doc(db, 'orders', order.id), {
                                    otpVerified: !order.otpVerified,
                                  });
                                  setStatusNotice(
                                    !order.otpVerified
                                      ? `${order.orderNumber}-এর OTP যাচাইকৃত হিসেবে চিহ্নিত হয়েছে।`
                                      : `${order.orderNumber}-এর OTP যাচাই বাতিল করা হয়েছে।`
                                  );
                                } catch (err) {
                                  handleFirestoreError(
                                    err,
                                    OperationType.UPDATE,
                                    `orders/${order.id}`
                                  );
                                }
                              }}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                                order.otpVerified
                                  ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                                  : 'bg-white text-[#111111] border-[#EAECEF] hover:border-emerald-600 hover:text-emerald-700'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>
                                {order.otpVerified ? 'OTP যাচাইকৃত' : 'OTP যাচাই করুন'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Payment Verification Panel */}
                      <div className="rounded-xl border border-[#EAECEF] bg-[#F8F8FA] p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <Wallet className="w-4 h-4 text-[#E5006D]" />
                            <span className="font-bold text-[#111111]">
                              {order.paymentMethod === 'online_full'
                                ? 'সম্পূর্ণ অনলাইন পেমেন্ট'
                                : 'COD (অগ্রিম ডেলিভারি চার্জ)'}
                            </span>
                            {order.paymentChannel && (
                              <span className="px-2 py-0.5 rounded bg-white border border-[#EAECEF] font-semibold text-[#111111]">
                                {order.paymentChannel === 'bkash'
                                  ? 'bKash'
                                  : order.paymentChannel === 'nagad'
                                    ? 'Nagad'
                                    : 'গেটওয়ে'}
                              </span>
                            )}
                            {order.deliveryZone && (
                              <span className="text-[#52525B]">
                                · {DELIVERY_ZONE_LABELS[order.deliveryZone]}
                              </span>
                            )}
                          </div>
                          <span
                            className={`px-2.5 py-0.5 text-[11px] font-semibold rounded border ${
                              PAYMENT_STATUS_META[order.paymentStatus || 'pending'].className
                            }`}
                          >
                            {PAYMENT_STATUS_META[order.paymentStatus || 'pending'].label}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                          <div className="bg-white border border-[#EAECEF] rounded-lg px-2.5 py-1.5">
                            <p className="text-[10px] text-[#52525B]">এখন প্রাপ্য</p>
                            <p className="font-bold text-[#E5006D] tabular-nums">
                              ৳ {(order.payableNow ?? order.totalPrice).toLocaleString('bn-BD')}
                            </p>
                          </div>
                          <div className="bg-white border border-[#EAECEF] rounded-lg px-2.5 py-1.5">
                            <p className="text-[10px] text-[#52525B]">ডেলিভারিতে বাকি</p>
                            <p className="font-bold text-[#111111] tabular-nums">
                              ৳ {(order.dueOnDelivery ?? 0).toLocaleString('bn-BD')}
                            </p>
                          </div>
                          <div className="bg-white border border-[#EAECEF] rounded-lg px-2.5 py-1.5">
                            <p className="text-[10px] text-[#52525B]">প্রেরকের নম্বর</p>
                            <p className="font-semibold text-[#111111] tabular-nums truncate">
                              {order.paymentSenderNumber || 'জমা হয়নি'}
                            </p>
                          </div>
                          <div className="bg-white border border-[#EAECEF] rounded-lg px-2.5 py-1.5">
                            <p className="text-[10px] text-[#52525B]">TrxID</p>
                            <p className="font-semibold text-[#111111] tabular-nums truncate">
                              {order.paymentTrxId || 'জমা হয়নি'}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="flex items-center gap-2.5">
                            {order.paymentScreenshotUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewScreenshotUrl(order.paymentScreenshotUrl || null)
                                }
                                className="inline-flex items-center gap-2 px-2.5 py-1.5 bg-white border border-[#EAECEF] rounded-lg hover:border-[#E5006D] cursor-pointer text-xs font-medium text-[#111111]"
                              >
                                <img
                                  src={order.paymentScreenshotUrl}
                                  alt="পেমেন্ট স্ক্রিনশট"
                                  className="w-8 h-8 rounded object-cover border border-[#EAECEF]"
                                />
                                <span>স্ক্রিনশট বড় করে দেখুন</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#52525B]">
                                স্ক্রিনশট এখনো আপলোড হয়নি
                              </span>
                            )}
                            <a
                              href={buildOrderWhatsAppHref(settings, order)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-600 hover:text-white transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {order.paymentStatus !== 'verified' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await updateDoc(doc(db, 'orders', order.id), {
                                      paymentStatus: 'verified',
                                      status: 'confirmed',
                                      paymentVerifiedAt: serverTimestamp(),
                                      paymentVerifiedBy: (user?.email || 'admin').slice(0, 120),
                                    });
                                    setStatusNotice(
                                      `${order.orderNumber}-এর পেমেন্ট যাচাইকৃত ও অর্ডার কনফার্ম হয়েছে।`
                                    );
                                  } catch (err) {
                                    handleFirestoreError(
                                      err,
                                      OperationType.UPDATE,
                                      `orders/${order.id}`
                                    );
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>পেমেন্ট নিশ্চিত ও অর্ডার কনফার্ম</span>
                              </button>
                            )}
                            {order.paymentStatus !== 'rejected' &&
                              order.paymentStatus !== 'verified' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await updateDoc(doc(db, 'orders', order.id), {
                                        paymentStatus: 'rejected',
                                      });
                                      setStatusNotice(
                                        `${order.orderNumber}-এর জন্য গ্রাহকের কাছে পুনরায় প্রমাণ চাওয়া হয়েছে।`
                                      );
                                    } catch (err) {
                                      handleFirestoreError(
                                        err,
                                        OperationType.UPDATE,
                                        `orders/${order.id}`
                                      );
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                                >
                                  <span>পুনরায় প্রমাণ চান</span>
                                </button>
                              )}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {order.items.map((item, idx) => (
                          <div
                            key={`${item.productId}-${idx}`}
                            className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F8F8FA] border border-[#EAECEF]"
                          >
                            {item.image && (
                              <img
                                src={item.image}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                className="w-12 h-12 rounded-lg object-cover border border-[#EAECEF] shrink-0"
                              />
                            )}
                            <div className="min-w-0 flex-1 text-xs">
                              <p className="font-semibold text-[#111111] truncate">
                                {item.name}
                              </p>
                              <p className="text-[#52525B]">
                                রঙ: {item.colorName} · পরিমাণ:{' '}
                                {item.quantity.toLocaleString('bn-BD')}
                              </p>
                              <p className="font-semibold text-[#111111] tabular-nums">
                                ৳ {(item.price * item.quantity).toLocaleString('bn-BD')}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm pt-2 border-t border-[#EAECEF]">
                        <span className="inline-flex items-center gap-1.5 text-xs text-[#52525B]">
                          <Mail className="w-3.5 h-3.5 text-[#E5006D]" />
                          {order.emailSent
                            ? `ইমেইল পাঠানো হয়েছে (${ORDER_NOTIFICATION_EMAIL})`
                            : 'ড্যাশবোর্ডে সংরক্ষিত — সাথে সাথে সিঙ্ক হয়েছে'}
                        </span>
                        <div className="flex items-center gap-3 text-xs text-[#52525B]">
                          <span className="tabular-nums">
                            সাবটোটাল: ৳ {order.subtotal.toLocaleString('bn-BD')}
                          </span>
                          <span className="tabular-nums">
                            ডেলিভারি: ৳ {order.deliveryCharge.toLocaleString('bn-BD')}
                          </span>
                          <span className="text-sm font-bold text-[#E5006D] tabular-nums">
                            সর্বমোট: ৳ {order.totalPrice.toLocaleString('bn-BD')}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: WHATSAPP-STYLE CUSTOMER CHAT INBOX */}
          {activeTab === 'chats' && (
            <AdminChatInbox user={user} threads={chatThreads} products={products} />
          )}

          {/* TAB 4: BANNER, TAGS, SLOGAN, VARIETIES & ADS */}
          {activeTab === 'varieties_ads' && (
            <div className="space-y-6">
              {/* Primary First-Round Hero Banner, Tags & Slogan Editor */}
              <form
                onSubmit={handleSaveHeroSettings}
                className="bg-white border border-[#EAECEF] rounded-2xl p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EAECEF]">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#111111] flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-[#E5006D]" />
                      <span>প্রথম ব্যানার, ট্যাগ ও স্লোগান পরিবর্তন করুন</span>
                    </h2>
                    <p className="text-xs text-[#52525B] mt-0.5">
                      হোমপেজের উপরের ট্যাগলাইন, প্রধান শিরোনাম, স্লোগান ও প্রথম ব্যানারের ছবি এখান থেকে সাথে সাথে আপডেট হবে।
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#111111] mb-1">
                        শীর্ষ ট্যাগ / ক্যাটাগরি লাইন
                      </label>
                      <input
                        type="text"
                        maxLength={140}
                        value={heroTagline}
                        onChange={(e) => setHeroTagline(e.target.value)}
                        placeholder="যেমন: FeshoraBD · ফ্যাশন · লাইফস্টাইল · আরও অনেক কিছু"
                        className="w-full px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:bg-white focus:border-[#E5006D]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111111] mb-1">
                        প্রধান শিরোনাম (Headline)
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={heroHeadline}
                        onChange={(e) => setHeroHeadline(e.target.value)}
                        placeholder="যেমন: প্রতিদিনের স্টাইল ও আভিজাত্যের আধুনিক ঠিকানা"
                        className="w-full px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:bg-white focus:border-[#E5006D]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111111] mb-1">
                        স্লোগান (Slogan)
                      </label>
                      <input
                        type="text"
                        maxLength={140}
                        value={heroSlogan}
                        onChange={(e) => setHeroSlogan(e.target.value)}
                        placeholder="যেমন: «স্টাইলিশ থাকুন, আনন্দিত থাকুন»"
                        className="w-full px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:bg-white focus:border-[#E5006D]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111111] mb-1">
                        ব্যানারের ছোট লেবেল
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={heroBannerLabel}
                        onChange={(e) => setHeroBannerLabel(e.target.value)}
                        placeholder="যেমন: সর্বশেষ বিজ্ঞাপন ও নতুন কালেকশন"
                        className="w-full px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:bg-white focus:border-[#E5006D]"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#111111] mb-1">
                        প্রথম ব্যানারের শিরোনাম
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={heroBannerTitle}
                        onChange={(e) => setHeroBannerTitle(e.target.value)}
                        placeholder="যেমন: ঈদ স্পেশাল নতুন কালেকশন"
                        className="w-full px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:bg-white focus:border-[#E5006D]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111111] mb-1">
                        প্রথম ব্যানারের বিবরণ
                      </label>
                      <textarea
                        rows={2}
                        maxLength={320}
                        value={heroBannerSubtitle}
                        onChange={(e) => setHeroBannerSubtitle(e.target.value)}
                        placeholder="সংক্ষিপ্ত অফার বা কালেকশন বিবরণ লিখুন..."
                        className="w-full px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg focus:outline-none focus:bg-white focus:border-[#E5006D]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-[#111111]">
                        প্রথম ব্যানারের ছবি
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="url"
                          value={heroBannerImageUrl}
                          onChange={(e) => setHeroBannerImageUrl(e.target.value)}
                          placeholder="ব্যানারের ছবির লিংক বা আপলোড করুন"
                          className="flex-1 min-w-[180px] px-3 py-2 text-xs bg-[#F8F8FA] border border-[#EAECEF] rounded-lg"
                        />
                        <label className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-white border border-[#EAECEF] rounded-lg hover:border-[#E5006D] cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-[#E5006D]" />
                          <span>{uploadingImage ? 'আপলোড...' : 'আপলোড'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            disabled={uploadingImage}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) {
                                void uploadLocalFile(f, (url) =>
                                  setHeroBannerImageUrl(url)
                                );
                              }
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {accessToken && (
                          <button
                            type="button"
                            onClick={() => void openDrivePicker('hero')}
                            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-white border border-[#EAECEF] rounded-lg hover:border-[#E5006D] cursor-pointer"
                          >
                            <FolderOpen className="w-3.5 h-3.5 text-[#E5006D]" />
                            <span>Drive</span>
                          </button>
                        )}
                      </div>
                      {heroBannerImageUrl && (
                        <div className="aspect-[16/7] max-w-sm rounded-xl overflow-hidden bg-[#F8F8FA] border border-[#EAECEF]">
                          <img
                            src={heroBannerImageUrl}
                            alt="প্রথম ব্যানার প্রিভিউ"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={savingHero}
                    className="px-6 py-2.5 text-sm font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] disabled:opacity-50 cursor-pointer"
                  >
                    {savingHero
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'ব্যানার, ট্যাগ ও স্লোগান সংরক্ষণ করুন'}
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <div className="bg-white border border-[#EAECEF] rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-[#111111]">
                      পণ্যের ক্যাটাগরি ও ভ্যারাইটি
                    </h2>
                    <button
                      type="button"
                      onClick={() => void handleSyncDefaultVarieties()}
                      className="text-xs font-medium text-[#E5006D] hover:underline cursor-pointer"
                    >
                      সব ডিফল্ট ক্যাটাগরি যোগ করুন
                    </button>
                  </div>
                  <form onSubmit={handleAddVariety} className="flex gap-2">
                    <input
                      type="text"
                      value={newVarietyName}
                      onChange={(e) => setNewVarietyName(e.target.value)}
                      placeholder="নতুন ক্যাটাগরি নাম (যেমন: থ্রি-পিস)"
                      className="flex-1 px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-[#E5006D] cursor-pointer"
                    >
                      যোগ
                    </button>
                  </form>
                  <div className="space-y-2">
                    {varieties.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between px-3.5 py-2.5 bg-[#F8F8FA] border border-[#EAECEF] rounded-lg text-sm"
                      >
                        <span className="font-medium text-[#111111]">{v.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              title: 'ক্যাটাগরি মুছে ফেলবেন?',
                              description: `"${v.name}" ক্যাটাগরিটি তালিকা থেকে মুছে ফেলা হবে।`,
                              confirmLabel: 'মুছে ফেলুন',
                              onConfirm: async () => {
                                await deleteDoc(doc(db, 'varieties', v.id));
                                await onRefreshCatalog();
                              },
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ডিলিট</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-[#EAECEF] rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-[#111111]">
                      {editingPromoId
                        ? 'স্লাইডার ব্যানার এডিট করুন'
                        : 'অতিরিক্ত স্লাইডার ব্যানার ও বিজ্ঞাপন'}
                    </h2>
                    {editingPromoId && (
                      <button
                        type="button"
                        onClick={resetPromoForm}
                        className="text-xs font-semibold text-[#E5006D] cursor-pointer"
                      >
                        বাতিল
                      </button>
                    )}
                  </div>
                  <form
                    onSubmit={handleSavePromotion}
                    className={`space-y-3 bg-[#F8F8FA] p-4 rounded-xl border ${
                      editingPromoId
                        ? 'border-[#E5006D] ring-2 ring-[#E5006D]/15'
                        : 'border-[#EAECEF]'
                    }`}
                  >
                    <input
                      type="text"
                      required
                      value={promoTitle}
                      onChange={(e) => setPromoTitle(e.target.value)}
                      placeholder="বিজ্ঞাপনের শিরোনাম *"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#EAECEF] rounded-lg"
                    />
                    <input
                      type="text"
                      value={promoSubtitle}
                      onChange={(e) => setPromoSubtitle(e.target.value)}
                      placeholder="সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#EAECEF] rounded-lg"
                    />
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="url"
                        required
                        value={promoImageUrl}
                        onChange={(e) => setPromoImageUrl(e.target.value)}
                        placeholder="ব্যানারের ছবির লিংক বা আপলোড করুন *"
                        className="flex-1 min-w-[180px] px-3 py-2 text-xs bg-white border border-[#EAECEF] rounded-lg"
                      />
                      <label className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-white border border-[#EAECEF] rounded-lg cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#E5006D]" />
                        <span>আপলোড</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void uploadLocalFile(f, (url) => setPromoImageUrl(url));
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {accessToken && (
                        <button
                          type="button"
                          onClick={() => void openDrivePicker('promo')}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-white border border-[#EAECEF] rounded-lg cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-[#E5006D]" />
                          <span>Drive</span>
                        </button>
                      )}
                    </div>
                    <select
                      value={promoProductId}
                      onChange={(e) => setPromoProductId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#EAECEF] rounded-lg"
                    >
                      <option value="">নির্দিষ্ট পণ্যের সাথে লিংক করুন (ঐচ্ছিক)</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111111] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={promoActive}
                        onChange={(e) => setPromoActive(e.target.checked)}
                      />
                      <span>হোমপেজে সক্রিয় রাখুন</span>
                    </label>
                    <button
                      type="submit"
                      className="w-full py-2.5 text-sm font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] cursor-pointer"
                    >
                      {editingPromoId
                        ? 'বিজ্ঞাপন আপডেট করুন'
                        : 'বিজ্ঞাপন প্রকাশ করুন'}
                    </button>
                  </form>

                  <div className="space-y-2.5">
                    {promotions.map((promo) => (
                      <div
                        key={promo.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-3 border border-[#EAECEF] rounded-xl"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={promo.imageUrl}
                            alt={promo.title}
                            referrerPolicy="no-referrer"
                            className="w-16 h-11 rounded-lg object-cover border border-[#EAECEF] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#111111] truncate">
                              {promo.title}
                            </p>
                            <p className="text-xs text-[#52525B]">
                              {promo.active ? 'সক্রিয়' : 'বন্ধ'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPromoId(promo.id);
                              setPromoTitle(promo.title);
                              setPromoSubtitle(promo.subtitle || '');
                              setPromoImageUrl(promo.imageUrl);
                              setPromoProductId(promo.productId || '');
                              setPromoActive(promo.active);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white text-[#111111] border border-[#EAECEF] rounded-lg hover:border-[#E5006D] hover:text-[#E5006D] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>এডিট</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: 'বিজ্ঞাপনটি মুছে ফেলবেন?',
                                description: `"${promo.title}" হোমপেজ থেকে সরিয়ে ফেলা হবে।`,
                                confirmLabel: 'মুছে ফেলুন',
                                onConfirm: async () => {
                                  await deleteDoc(doc(db, 'promotions', promo.id));
                                  if (editingPromoId === promo.id) {
                                    resetPromoForm();
                                  }
                                  await onRefreshCatalog();
                                },
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-red-50 text-red-600 border border-red-200 rounded-lg hover:bg-red-600 hover:text-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>ডিলিট</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: SETTINGS */}
          {activeTab === 'settings' && (
            <form
              onSubmit={handleSaveSettings}
              className="max-w-xl bg-white border border-[#EAECEF] rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-[#E5006D]" />
                <h2 className="font-display text-lg font-bold text-[#111111]">
                  শপ পিকআপ ঠিকানা ও ডেলিভারি চার্জ
                </h2>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111111] mb-1">
                  পিকআপ ঠিকানা
                </label>
                <input
                  type="text"
                  required
                  value={pickupAddress}
                  onChange={(e) => setPickupAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111111] mb-1">
                  পিকআপের সময়সূচি
                </label>
                <input
                  type="text"
                  required
                  value={pickupHours}
                  onChange={(e) => setPickupHours(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#111111] mb-1">
                    কল নম্বর
                  </label>
                  <input
                    type="text"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#111111] mb-1">
                    WhatsApp নম্বর
                  </label>
                  <input
                    type="text"
                    required
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#111111] mb-1">
                    bKash নম্বর
                  </label>
                  <input
                    type="text"
                    required
                    value={bkashNumber}
                    onChange={(e) => setBkashNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111111] mb-1">
                    Nagad নম্বর
                  </label>
                  <input
                    type="text"
                    required
                    value={nagadNumber}
                    onChange={(e) => setNagadNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111111] mb-1">
                    অ্যাকাউন্ট ধরন
                  </label>
                  <select
                    value={mfsAccountType}
                    onChange={(e) =>
                      setMfsAccountType(
                        e.target.value as 'personal' | 'merchant' | 'agent'
                      )
                    }
                    className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg bg-white"
                  >
                    {(
                      Object.keys(MFS_ACCOUNT_TYPE_LABELS) as Array<
                        'personal' | 'merchant' | 'agent'
                      >
                    ).map((t) => (
                      <option key={t} value={t}>
                        {MFS_ACCOUNT_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111111] mb-1">
                  ফেসবুক পেজ লিংক
                </label>
                <input
                  type="url"
                  value={facebookUrl}
                  onChange={(e) => setFacebookUrl(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#111111] mb-1">
                    ডিমলা / নীলফামারী (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={deliveryDimla}
                    onChange={(e) => setDeliveryDimla(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111111] mb-1">
                    ঢাকার ভেতরে চার্জ (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={deliveryInside}
                    onChange={(e) => setDeliveryInside(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111111] mb-1">
                    ঢাকার বাইরে চার্জ (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={deliveryOutside}
                    onChange={(e) => setDeliveryOutside(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FDF2F7] border border-[#E5006D]/20 text-xs text-[#111111] space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-[#E5006D]" />
                  <span>অটোমেটিক পেমেন্ট গেটওয়ে স্ট্যাটাস</span>
                </p>
                <p className="text-[#52525B] leading-relaxed">
                  {gatewayStatus?.autoVerificationAvailable
                    ? `অটো পেমেন্ট ভেরিফিকেশন সক্রিয় (${gatewayStatus.activeProvider})।`
                    : 'ম্যানুয়াল যাচাই চালু আছে — অটোমেটিক ডিপোজিট ও ট্রানজেকশন ভেরিফিকেশনের জন্য ভবিষ্যতে অফিশিয়াল bKash Merchant বা SSLCommerz API কী Settings → Secrets-এ যুক্ত করলেই স্বয়ংক্রিয়ভাবে চালু হবে।'}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F8F8FA] border border-[#EAECEF] text-xs text-[#52525B] space-y-1">
                <p className="font-semibold text-[#111111]">অনুমোদিত অ্যাডমিন অ্যাকাউন্টসমূহ</p>
                <p className="break-all">{ADMIN_EMAILS.join(' · ')}</p>
              </div>

              <button
                type="submit"
                className="px-6 py-2.5 text-sm font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] cursor-pointer"
              >
                সেটিংস সংরক্ষণ করুন
              </button>

              <div className="pt-5 mt-2 border-t border-[#EAECEF] space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-red-700">
                    ডাটাবেস ক্লিনআপ (সব টেস্ট ডেটা ও পণ্য মুছুন)
                  </h3>
                  <p className="text-xs text-[#52525B] mt-1 leading-relaxed">
                    Firestore-এ সংরক্ষিত সকল পণ্য, বিজ্ঞাপন, রিভিউ, টেস্ট অর্ডার ও চ্যাট স্থায়ীভাবে মুছে ফেলতে নিচের বাটনে ক্লিক করুন। অ্যাডমিন অ্যাকাউন্ট, গ্রাহক প্রোফাইল ও শপ সেটিংস নিরাপদ থাকবে।
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        title: 'সব পণ্য ও টেস্ট ডেটা মুছে ফেলবেন?',
                        description:
                          'ডাটাবেস থেকে সকল পণ্য, বিজ্ঞাপন, রিভিউ, অর্ডার ও চ্যাট স্থায়ীভাবে মুছে যাবে। এই কাজটি আর ফিরিয়ে আনা যাবে না।',
                        confirmLabel: 'সব মুছে ফেলুন',
                        onConfirm: async () => {
                          await handleClearAllTestData(false);
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>সব পণ্য ও টেস্ট ডেটা মুছুন</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        title: 'ক্যাটাগরিসহ সব ডেটা মুছে ফেলবেন?',
                        description:
                          'সকল পণ্য, ক্যাটাগরি, বিজ্ঞাপন, রিভিউ, অর্ডার ও চ্যাট স্থায়ীভাবে মুছে যাবে। এই কাজটি আর ফিরিয়ে আনা যাবে না।',
                        confirmLabel: 'ক্যাটাগরিসহ মুছুন',
                        onConfirm: async () => {
                          await handleClearAllTestData(true);
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ক্যাটাগরিসহ সব মুছুন</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* TAB 6: ADMINS & USERS */}
          {activeTab === 'admins' && (
            <AdminUsersTab
              currentUid={user.uid}
              onStatusNotice={(msg) => setStatusNotice(msg)}
              onRequestConfirm={(action) => setConfirmAction(action)}
            />
          )}
        </div>
      </div>

      {/* Google Drive Image Picker Modal */}
      {driveModalTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 border border-[#EAECEF] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#111111]">
                Google Drive থেকে ছবি নির্বাচন করুন
              </h3>
              <button
                type="button"
                onClick={() => setDriveModalTarget(null)}
                className="text-sm text-[#52525B] hover:text-[#111111] cursor-pointer"
              >
                বন্ধ
              </button>
            </div>

            {loadingDrive ? (
              <p className="text-sm text-[#52525B] py-8 text-center">ছবি লোড হচ্ছে...</p>
            ) : driveFiles.length === 0 ? (
              <p className="text-sm text-[#52525B] py-8 text-center">
                আপনার Google Drive-এ কোনো ছবি পাওয়া যায়নি।
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {driveFiles.map((file) => {
                  const chosenUrl =
                    file.webContentLink ||
                    file.thumbnailLink?.replace('=s220', '=s1000') ||
                    '';
                  if (!chosenUrl) return null;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => {
                        if (driveModalTarget === 'product') {
                          setProdImages((prev) => [...prev, chosenUrl].slice(0, 6));
                        } else if (driveModalTarget === 'hero') {
                          setHeroBannerImageUrl(chosenUrl);
                        } else {
                          setPromoImageUrl(chosenUrl);
                        }
                        setDriveModalTarget(null);
                      }}
                      className="p-2 border border-[#EAECEF] rounded-xl hover:border-[#E5006D] text-left cursor-pointer"
                    >
                      <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#F8F8FA] mb-1.5">
                        <img
                          src={file.thumbnailLink || chosenUrl}
                          alt={file.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <p className="text-xs text-[#111111] truncate">{file.name}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#EAECEF] space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-bold text-[#111111]">
              {confirmAction.title}
            </h3>
            <p className="text-sm text-[#52525B]">{confirmAction.description}</p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 text-sm font-medium border border-[#EAECEF] rounded-lg hover:bg-[#F8F8FA] cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void runConfirmedAction()}
                className="px-4 py-2 text-sm font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] disabled:opacity-50 cursor-pointer"
              >
                {confirmBusy ? 'অপেক্ষা করুন...' : confirmAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Payment Screenshot Lightbox Modal */}
      {previewScreenshotUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewScreenshotUrl(null)}
        >
          <div
            className="relative bg-white rounded-2xl max-w-xl w-full p-3 border border-[#EAECEF] space-y-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2 pt-1">
              <p className="text-sm font-bold text-[#111111]">পেমেন্ট স্ক্রিনশট</p>
              <button
                type="button"
                onClick={() => setPreviewScreenshotUrl(null)}
                aria-label="বন্ধ করুন"
                className="p-1.5 rounded-lg text-[#52525B] hover:text-[#111111] hover:bg-[#F8F8FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewScreenshotUrl}
              alt="পেমেন্ট স্ক্রিনশট"
              className="w-full max-h-[75vh] object-contain rounded-xl bg-[#F8F8FA]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
