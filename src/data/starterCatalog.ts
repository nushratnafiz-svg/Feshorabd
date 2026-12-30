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
  { id: 'var-cosmetics-makeup', name: 'কসমেটিকস ও মেকআপ', sortOrder: 4 },
  { id: 'var-lipstick-eye', name: 'লিপস্টিক ও আইশেড', sortOrder: 5 },
  { id: 'var-skincare', name: 'স্কিনকেয়ার ও কসমেটিক্স', sortOrder: 6 },
  { id: 'var-perfume', name: 'পারফিউম ও বডি মিস্ট', sortOrder: 7 },
  { id: 'var-bag', name: 'ব্যাগ ও অ্যাক্সেসরিজ', sortOrder: 8 },
  { id: 'var-jewelry', name: 'গহনা ও চুড়ি', sortOrder: 9 },
  { id: 'var-lifestyle', name: 'পাঞ্জাবি ও গিফট', sortOrder: 10 },
  { id: 'var-footwear', name: 'জুতা ও স্যান্ডেল', sortOrder: 11 },
];

export const MULTICOLOR_SWATCH_GRADIENT =
  'conic-gradient(from 0deg, #E5006D, #FF7A00, #FACC15, #10B981, #3B82F6, #8B5CF6, #E5006D)';

export const MULTICOLOR_OPTION = { name: 'মাল্টিকালার', hex: 'multicolor' } as const;

export const FASHION_COLOR_PRESETS = [
  MULTICOLOR_OPTION,
  { name: 'কালো', hex: '#111111' },
  { name: 'সাদা', hex: '#FFFFFF' },
  { name: 'লাল', hex: '#DC2626' },
  { name: 'মেরুন', hex: '#7F1D1D' },
  { name: 'রোজ ম্যাজেন্টা', hex: '#E5006D' },
  { name: 'গোলাপি', hex: '#F472B6' },
  { name: 'নীল', hex: '#2563EB' },
  { name: 'নেভি ব্লু', hex: '#1E3A8A' },
  { name: 'সবুজ', hex: '#15803D' },
  { name: 'হলুদ', hex: '#EAB308' },
  { name: 'বেগুনি', hex: '#7C3AED' },
  { name: 'পেস্টেল পিচ', hex: '#FDBA74' },
  { name: 'ক্রিম', hex: '#FEF3C7' },
  { name: 'ছাই / অ্যাশ', hex: '#6B7280' },
  { name: 'গোল্ডেন', hex: '#CA8A04' },
] as const;

export const COSMETICS_SHADE_PRESETS = [
  { name: 'মাল্টি-শেড প্যালেট', hex: 'multicolor' },
  { name: 'নিউড রোজ', hex: '#C87D87' },
  { name: 'ভেলভেট রেড', hex: '#B91C1C' },
  { name: 'রুবি রেড', hex: '#E11D48' },
  { name: 'বেরি প্লাম', hex: '#881337' },
  { name: 'মভ পিঙ্ক', hex: '#B76E79' },
  { name: 'কোরাল পিচ', hex: '#FB7185' },
  { name: 'রোজ গোল্ড', hex: '#D4A5A5' },
  { name: 'টেরাকোটা', hex: '#C2410C' },
  { name: 'চকোলেট ব্রাউন', hex: '#6D4C41' },
  { name: 'শ্যাম্পেন গ্লো', hex: '#F3E5AB' },
  { name: 'আইভরি বেস', hex: '#F5E6D3' },
  { name: 'ওয়ার্ম বেজ', hex: '#D9B38C' },
  { name: 'ডিপ ক্যারামেল', hex: '#A47148' },
] as const;

export type ColorFilterOption =
  | 'all'
  | 'multicolor'
  | 'red_maroon'
  | 'pink_rose'
  | 'black'
  | 'white_cream'
  | 'blue'
  | 'green'
  | 'yellow_gold'
  | 'purple'
  | 'cosmetic_nude';

export const COLOR_FILTER_LABELS: Record<ColorFilterOption, string> = {
  all: 'সকল রঙ / শেড',
  multicolor: 'মাল্টিকালার',
  red_maroon: 'লাল / মেরুন',
  pink_rose: 'গোলাপি / রোজ',
  black: 'কালো',
  white_cream: 'সাদা / ক্রিম',
  blue: 'নীল / নেভি',
  green: 'সবুজ',
  yellow_gold: 'হলুদ / গোল্ডেন',
  purple: 'বেগুনি / প্লাম',
  cosmetic_nude: 'নিউড / ব্রাউন শেড',
};

export function isMulticolorValue(hex?: string, name?: string): boolean {
  const h = (hex || '').trim().toLowerCase();
  const n = (name || '').trim().toLowerCase();
  return (
    h === 'multicolor' ||
    h.startsWith('multi') ||
    n.includes('মাল্টি') ||
    n.includes('বহু রঙ') ||
    n.includes('multicolor') ||
    n.includes('multi-color')
  );
}

export function getColorSwatchStyle(hex?: string, name?: string): { background: string } {
  if (isMulticolorValue(hex, name)) {
    return { background: MULTICOLOR_SWATCH_GRADIENT };
  }
  return { background: hex && hex.trim() ? hex : '#111111' };
}

export function isCosmeticsVariety(variety?: string): boolean {
  const v = (variety || '').trim().toLowerCase();
  return [
    'কসমেটিক',
    'স্কিনকেয়ার',
    'মেকআপ',
    'লিপস্টিক',
    'আইশেড',
    'পারফিউম',
    'বডি মিস্ট',
    'বিউটি',
    'সিরাম',
    'ফাউন্ডেশন',
    'cosmetic',
    'makeup',
    'skincare',
    'lipstick',
    'perfume',
    'beauty',
  ].some((kw) => v.includes(kw));
}

export function productHasMulticolor(
  colors: Array<{ name: string; hex: string }>
): boolean {
  return (
    colors.length >= 2 ||
    colors.some((c) => isMulticolorValue(c.hex, c.name))
  );
}

export function colorMatchesFilter(
  colors: Array<{ name: string; hex: string }>,
  filter: ColorFilterOption
): boolean {
  if (filter === 'all') return true;
  if (filter === 'multicolor') {
    return productHasMulticolor(colors);
  }
  const keywordMap: Record<Exclude<ColorFilterOption, 'all' | 'multicolor'>, string[]> = {
    red_maroon: ['লাল', 'মেরুন', 'রুবি', 'ভেলভেট', 'red', 'maroon', 'ruby', 'scarlet'],
    pink_rose: ['গোলাপি', 'রোজ', 'পিঙ্ক', 'ম্যাজেন্টা', 'কোরাল', 'মভ', 'pink', 'rose', 'magenta'],
    black: ['কালো', 'ব্ল্যাক', 'black', '#111111', '#000000'],
    white_cream: ['সাদা', 'ক্রিম', 'আইভরি', 'শ্যাম্পেন', 'white', 'cream', 'ivory'],
    blue: ['নীল', 'নেভি', 'আকাশি', 'blue', 'navy', 'teal'],
    green: ['সবুজ', 'জলপাই', 'green', 'olive', 'emerald'],
    yellow_gold: ['হলুদ', 'গোল্ড', 'সোনালি', 'মাস্টার্ড', 'yellow', 'gold'],
    purple: ['বেগুনি', 'প্লাম', 'ভায়োলেট', 'ল্যাভেন্ডার', 'purple', 'plum', 'berry'],
    cosmetic_nude: ['নিউড', 'ব্রাউন', 'টেরাকোটা', 'ক্যারামেল', 'বেজ', 'nude', 'brown', 'beige'],
  };
  const keys = keywordMap[filter];
  return colors.some((c) => {
    const combined = `${c.name} ${c.hex}`.toLowerCase();
    return keys.some((k) => combined.includes(k));
  });
}

