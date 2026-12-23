import { Home, LayoutGrid, MessageCircle, ShoppingCart, Truck } from 'lucide-react';
import { SpaTab } from '../types';

interface BottomTabBarProps {
  activeTab: SpaTab;
  cartCount: number;
  hasUnreadChat: boolean;
  onSelectTab: (tab: SpaTab) => void;
}

export function BottomTabBar({
  activeTab,
  cartCount,
  hasUnreadChat,
  onSelectTab,
}: BottomTabBarProps) {
  return (
    <nav
      aria-label="প্রধান নেভিগেশন"
      className="fixed bottom-0 inset-x-0 z-40 h-14 bg-white/95 backdrop-blur-sm border-t border-[#EAECEF] shadow-[0_-4px_16px_rgba(0,0,0,0.04)]"
    >
      <div className="max-w-lg mx-auto h-full grid grid-cols-4 items-center px-2">
        {/* 1. Home Icon */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          aria-label="হোম"
          title="হোম"
          aria-current={activeTab === 'home' ? 'page' : undefined}
          className={`h-full flex items-center justify-center transition-colors cursor-pointer ${
            activeTab === 'home'
              ? 'text-[#E5006D]'
              : 'text-[#52525B] hover:text-[#111111]'
          }`}
        >
          <span
            className={`p-2 rounded-xl transition-colors ${
              activeTab === 'home' ? 'bg-[#FDF2F7]' : ''
            }`}
          >
            <Home className="w-5 h-5" strokeWidth={activeTab === 'home' ? 2.4 : 2} />
          </span>
        </button>

        {/* 2. Products Icon */}
        <button
          type="button"
          onClick={() => onSelectTab('products')}
          aria-label="সকল পণ্য"
          title="সকল পণ্য"
          aria-current={activeTab === 'products' ? 'page' : undefined}
          className={`h-full flex items-center justify-center transition-colors cursor-pointer ${
            activeTab === 'products'
              ? 'text-[#E5006D]'
              : 'text-[#52525B] hover:text-[#111111]'
          }`}
        >
          <span
            className={`p-2 rounded-xl transition-colors ${
              activeTab === 'products' ? 'bg-[#FDF2F7]' : ''
            }`}
          >
            <LayoutGrid className="w-5 h-5" strokeWidth={activeTab === 'products' ? 2.4 : 2} />
          </span>
        </button>

        {/* 3. Admin Chat Icon */}
        <button
          type="button"
          onClick={() => onSelectTab('chat')}
          aria-label="অ্যাডমিনের সাথে চ্যাট"
          title="অ্যাডমিনের সাথে চ্যাট"
          aria-current={activeTab === 'chat' ? 'page' : undefined}
          className={`h-full flex items-center justify-center transition-colors cursor-pointer ${
            activeTab === 'chat'
              ? 'text-[#E5006D]'
              : 'text-[#52525B] hover:text-[#111111]'
          }`}
        >
          <span
            className={`relative p-2 rounded-xl transition-colors ${
              activeTab === 'chat' ? 'bg-[#FDF2F7]' : ''
            }`}
          >
            <MessageCircle
              className="w-5 h-5"
              strokeWidth={activeTab === 'chat' ? 2.4 : 2}
            />
            {hasUnreadChat && (
              <span
                aria-label="নতুন মেসেজ"
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E5006D]"
              />
            )}
          </span>
        </button>

        {/* 4. Cart & Delivery Logo Icon */}
        <button
          type="button"
          onClick={() => onSelectTab('cart_delivery')}
          aria-label="কার্ট ও ডেলিভারি"
          title="কার্ট ও ডেলিভারি"
          aria-current={activeTab === 'cart_delivery' ? 'page' : undefined}
          className={`h-full flex items-center justify-center transition-colors cursor-pointer ${
            activeTab === 'cart_delivery'
              ? 'text-[#E5006D]'
              : 'text-[#52525B] hover:text-[#111111]'
          }`}
        >
          <span
            className={`relative inline-flex items-center gap-1 px-2.5 py-2 rounded-xl transition-colors ${
              activeTab === 'cart_delivery' ? 'bg-[#FDF2F7]' : ''
            }`}
          >
            <ShoppingCart
              className="w-4 h-4"
              strokeWidth={activeTab === 'cart_delivery' ? 2.4 : 2}
            />
            <Truck
              className="w-4 h-4"
              strokeWidth={activeTab === 'cart_delivery' ? 2.4 : 2}
            />
            {cartCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E5006D] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {cartCount.toLocaleString('bn-BD')}
              </span>
            )}
          </span>
        </button>
      </div>
    </nav>
  );
}
