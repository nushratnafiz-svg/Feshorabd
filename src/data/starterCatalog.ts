import {
  DeliveryZone,
  Order,
  ShopSettings,
  Variety,
} from '../types';

export const FESHORA_LOGO_URL = '/assets/aistudio/FB_IMG_1797173119620_128500a3.jpg';
export const FESHORA_HERO_IMAGE = '/src/assets/images/hero_feshora_showcase_1797176114939.jpg';
export const FESHORA_FACEBOOK_URL = 'https://www.facebook.com/share/1A76m9CEUR/';
export const ADMIN_EMAIL = 'nushratnafiz@gmail.com';
export const ORDER_NOTIFICATION_EMAIL = 'jannatarajinu9696@gmail.com';
export const DEFAULT_WHATSAPP_NUMBER = '01717538596';
export const DEFAULT_MFS_NUMBER = '01717538596';
export const ADMIN_EMAILS = [
  'nushratnafiz@gmail.com',
  'jannatarajinu9696@gmail.com',
] as const;

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return (ADMIN_EMAILS as readonly string[]).includes(email.trim().toLowerCase());
}

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  pickupAddress: 'ডিমলা সরকারি টেকনিক্যাল স্কুল ও কলেজ-এর পাশে, ডিমলা, নীলফামারী',
  pickupHours: 'সকাল ১১:০০ – রাত ৮:০০ (প্রতিদিন খোলা)',
  contactPhone: '01306055063',
  whatsappNumber: DEFAULT_WHATSAPP_NUMBER,
  bkashNumber: DEFAULT_MFS_NUMBER,
  nagadNumber: DEFAULT_MFS_NUMBER,
  mfsAccountType: 'personal',
  facebookUrl: FESHORA_FACEBOOK_URL,
  deliveryChargeDimla: 50,
  deliveryChargeInside: 80,
  deliveryChargeOutside: 150,
  heroTagline: 'FeshoraBD · ফ্যাশন · লাইফস্টাইল · আরও অনেক কিছু',
  heroHeadline: 'প্রতিদিনের স্টাইল ও আভিজাত্যের আধুনিক ঠিকানা',
  heroSlogan: '«স্টাইলিশ থাকুন, আনন্দিত থাকুন»',
  heroBannerLabel: 'সর্বশেষ বিজ্ঞাপন ও নতুন কালেকশন',
  heroBannerTitle: 'আভিজাত্য ও আধুনিকতার সমন্বয়ে FeshoraBD নতুন কালেকশন',
  heroBannerSubtitle:
    'বাছাইকৃত থ্রি-পিস, শাড়ি ও লাইফস্টাইল পণ্য — ঘরে বসেই হোম ডেলিভারি অথবা শপ পিকআপ বুকিং সুবিধায়।',
  heroBannerImageUrl: FESHORA_HERO_IMAGE,
};

export function normalizeShopSettings(raw?: Partial<ShopSettings> | null): ShopSettings {
  const merged: ShopSettings = {
    ...DEFAULT_SHOP_SETTINGS,
    ...(raw || {}),
  };
  if (!merged.contactPhone || merged.contactPhone.trim() === '01700-000000') {
    merged.contactPhone = DEFAULT_SHOP_SETTINGS.contactPhone;
  }
  if (!merged.whatsappNumber || !merged.whatsappNumber.trim()) {
    merged.whatsappNumber = DEFAULT_WHATSAPP_NUMBER;
  }
  if (!merged.bkashNumber || !merged.bkashNumber.trim()) {
    merged.bkashNumber = DEFAULT_MFS_NUMBER;
  }
  if (!merged.nagadNumber || !merged.nagadNumber.trim()) {
    merged.nagadNumber = DEFAULT_MFS_NUMBER;
  }
  if (!merged.mfsAccountType) {
    merged.mfsAccountType = 'personal';
  }
  if (typeof merged.deliveryChargeDimla !== 'number' || Number.isNaN(merged.deliveryChargeDimla)) {
    merged.deliveryChargeDimla = DEFAULT_SHOP_SETTINGS.deliveryChargeDimla;
  }
  if (
    !merged.pickupAddress ||
    merged.pickupAddress.includes('হাউস ২৪, রোড ৭, ধানমন্ডি')
  ) {
    merged.pickupAddress = DEFAULT_SHOP_SETTINGS.pickupAddress;
  }
  if (!merged.heroTagline || !merged.heroTagline.trim()) {
    merged.heroTagline = DEFAULT_SHOP_SETTINGS.heroTagline;
  }
  if (!merged.heroHeadline || !merged.heroHeadline.trim()) {
    merged.heroHeadline = DEFAULT_SHOP_SETTINGS.heroHeadline;
  }
  if (!merged.heroSlogan || !merged.heroSlogan.trim()) {
    merged.heroSlogan = DEFAULT_SHOP_SETTINGS.heroSlogan;
  }
  if (!merged.heroBannerLabel || !merged.heroBannerLabel.trim()) {
    merged.heroBannerLabel = DEFAULT_SHOP_SETTINGS.heroBannerLabel;
  }
  if (!merged.heroBannerTitle || !merged.heroBannerTitle.trim()) {
    merged.heroBannerTitle = DEFAULT_SHOP_SETTINGS.heroBannerTitle;
  }
  if (typeof merged.heroBannerSubtitle !== 'string' || !merged.heroBannerSubtitle.trim()) {
    merged.heroBannerSubtitle = DEFAULT_SHOP_SETTINGS.heroBannerSubtitle;
  }
  if (!merged.heroBannerImageUrl || !merged.heroBannerImageUrl.trim()) {
    merged.heroBannerImageUrl = DEFAULT_SHOP_SETTINGS.heroBannerImageUrl;
  }
  return merged;
}

export const DELIVERY_ZONE_LABELS: Record<DeliveryZone, string> = {
  dimla_nilphamari: 'ডিমলা / নীলফামারী',
  inside_dhaka: 'ঢাকার ভেতরে',
  outside_dhaka: 'ঢাকার বাইরে',
  pickup: 'শপ পিকআপ (বিনামূল্যে)',
};

export const MFS_ACCOUNT_TYPE_LABELS: Record<'personal' | 'merchant' | 'agent', string> = {
  personal: 'পার্সোনাল (Send Money)',
  merchant: 'মার্চেন্ট (Payment)',
  agent: 'এজেন্ট (Cash Out)',
};

export function getDeliveryChargeForZone(zone: DeliveryZone, settings: ShopSettings): number {
  if (zone === 'pickup') return 0;
  if (zone === 'dimla_nilphamari') {
    return typeof settings.deliveryChargeDimla === 'number' ? settings.deliveryChargeDimla : 50;
  }
  if (zone === 'inside_dhaka') return settings.deliveryChargeInside ?? 80;
  return settings.deliveryChargeOutside ?? 150;
}

export function formatWhatsAppHref(rawPhone: string, message?: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  const international = digits.startsWith('88')
    ? digits
    : digits.startsWith('0')
      ? `88${digits}`
      : `880${digits}`;
  return message
    ? `https://wa.me/${international}?text=${encodeURIComponent(message)}`
    : `https://wa.me/${international}`;
}

export function buildOrderWhatsAppHref(settings: ShopSettings, order: Order): string {
  const waNumber = settings.whatsappNumber || DEFAULT_WHATSAPP_NUMBER;
  const methodLabel =
    order.paymentMethod === 'online_full'
      ? 'সম্পূর্ণ অনলাইন পেমেন্ট'
      : 'ক্যাশ অন ডেলিভারি (অগ্রিম ডেলিভারি চার্জ)';
  const channelLabel =
    order.paymentChannel === 'nagad'
      ? 'Nagad'
      : order.paymentChannel === 'gateway'
        ? 'Online Gateway'
        : 'bKash';
  const payable =
    typeof order.payableNow === 'number'
      ? order.payableNow
      : order.paymentMethod === 'online_full'
        ? order.totalPrice
        : order.deliveryCharge;
  const lines = [
    `আসসালামু আলাইকুম FeshoraBD!`,
    `অর্ডার নম্বর: ${order.orderNumber}`,
    order.parcelOtp ? `পার্সেল OTP: ${order.parcelOtp}` : '',
    `নাম: ${order.customerName}`,
    `মোবাইল: ${order.phone}`,
    `পেমেন্ট ধরন: ${methodLabel} (${channelLabel})`,
    `এখন পরিশোধযোগ্য: ৳ ${payable}`,
    order.paymentSenderNumber ? `প্রেরক নম্বর: ${order.paymentSenderNumber}` : '',
    order.paymentTrxId ? `TrxID: ${order.paymentTrxId}` : '',
    `পেমেন্ট অবস্থা: ${
      order.paymentStatus === 'verified'
        ? 'যাচাইকৃত'
        : order.paymentStatus === 'submitted'
          ? 'প্রমাণ জমা হয়েছে (রিভিউ বাকি)'
          : 'পেমেন্ট অপেক্ষমান — স্ক্রিনশট পাঠাচ্ছি'
    }`,
  ].filter(Boolean);
  return formatWhatsAppHref(waNumber, lines.join('\n'));
}

export const STARTER_VARIETIES: Variety[] = [
  { id: 'var-three-piece', name: 'থ্রি-পিস', sortOrder: 1 },
  { id: 'var-saree', name: 'শাড়ি', sortOrder: 2 },
  { id: 'var-kurti', name: 'কুর্তি ও টপস', sortOrder: 3 },
  { id: 'var-bag', name: 'ব্যাগ ও অ্যাক্সেসরিজ', sortOrder: 4 },
  { id: 'var-jewelry', name: 'গহনা ও চুড়ি', sortOrder: 5 },
  { id: 'var-skincare', name: 'স্কিনকেয়ার ও কসমেটিক্স', sortOrder: 6 },
  { id: 'var-lifestyle', name: 'পাঞ্জাবি ও গিফট', sortOrder: 7 },
  { id: 'var-footwear', name: 'জুতা ও স্যান্ডেল', sortOrder: 8 },
];
