export interface ProductColor {
  name: string;
  hex: string;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  variety: string;
  images: string[];
  colors: ProductColor[];
  isFeatured: boolean;
  isNew: boolean;
  inStock: boolean;
  adTagline?: string;
  createdAt?: unknown;
}

export interface Variety {
  id: string;
  name: string;
  sortOrder: number;
  createdAt?: unknown;
}

export interface Promotion {
  id: string;
  title: string;
  subtitle?: string;
  imageUrl: string;
  productId?: string;
  active: boolean;
  createdAt?: unknown;
}

export interface Review {
  id: string;
  productId: string;
  reviewerName: string;
  rating: number;
  comment: string;
  likesCount?: number;
  createdAt?: unknown;
  createdAtLabel?: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  image: string;
  colorName: string;
  colorHex: string;
  quantity: number;
  price: number;
}

export type OrderType = 'home_delivery' | 'pickup';
export type OrderStatus = 'pending' | 'confirmed' | 'delivered' | 'cancelled';
export type DeliveryZone = 'dimla_nilphamari' | 'inside_dhaka' | 'outside_dhaka' | 'pickup';
export type PaymentMethod = 'cod_advance' | 'online_full';
export type PaymentChannel = 'bkash' | 'nagad' | 'gateway';
export type PaymentTiming = 'paid_now' | 'pay_later_whatsapp';
export type PaymentStatus = 'pending' | 'submitted' | 'verified' | 'rejected';

export interface Order {
  id: string;
  userId?: string;
  orderNumber: string;
  orderType: OrderType;
  deliveryZone?: DeliveryZone;
  customerName: string;
  phone: string;
  location: string;
  address: string;
  items: OrderItem[];
  subtotal: number;
  deliveryCharge: number;
  totalPrice: number;
  status: OrderStatus;
  paymentMethod?: PaymentMethod;
  paymentChannel?: PaymentChannel;
  paymentTiming?: PaymentTiming;
  payableNow?: number;
  dueOnDelivery?: number;
  paymentStatus?: PaymentStatus;
  paymentSenderNumber?: string;
  paymentTrxId?: string;
  paymentScreenshotUrl?: string;
  paymentNote?: string;
  paymentVerifiedAt?: unknown;
  paymentVerifiedBy?: string;
  paymentGatewayProvider?: string;
  parcelOtp?: string;
  otpVerified?: boolean;
  notes?: string;
  emailSent: boolean;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  address: string;
  defaultDeliveryZone?: DeliveryZone;
  photoUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatThread {
  id: string;
  customerUid: string;
  customerName: string;
  customerPhone?: string;
  customerPhotoUrl?: string;
  lastMessage: string;
  lastSenderRole: 'customer' | 'admin';
  unreadByAdmin: boolean;
  unreadByCustomer: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  senderUid: string;
  senderRole: 'customer' | 'admin';
  senderName: string;
  text: string;
  createdAt?: unknown;
}

export interface ShopSettings {
  pickupAddress: string;
  pickupHours: string;
  contactPhone: string;
  whatsappNumber?: string;
  bkashNumber?: string;
  nagadNumber?: string;
  mfsAccountType?: 'personal' | 'merchant' | 'agent';
  facebookUrl: string;
  deliveryChargeDimla?: number;
  deliveryChargeInside: number;
  deliveryChargeOutside: number;
  heroTagline?: string;
  heroHeadline?: string;
  heroSlogan?: string;
  heroBannerLabel?: string;
  heroBannerTitle?: string;
  heroBannerSubtitle?: string;
  heroBannerImageUrl?: string;
  updatedAt?: unknown;
}

export interface CartItem {
  product: Product;
  selectedColor: ProductColor;
  quantity: number;
}

export type SortOption = 'newest' | 'price_asc' | 'price_desc';

export type SpaTab = 'home' | 'products' | 'chat' | 'cart_delivery';
