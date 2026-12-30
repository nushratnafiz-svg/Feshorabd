import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useEffect } from 'react';
import { getColorSwatchStyle, isCosmeticsVariety } from '../data/starterCatalog';
import { CartItem } from '../types';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQuantity: (productId: string, colorName: string, delta: number) => void;
  onRemoveItem: (productId: string, colorName: string) => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  isOpen,
  items,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
}: CartDrawerProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="শপিং ব্যাগ"
    >
      <div className="bg-white w-full max-w-md h-full flex flex-col border-l border-[#EAECEF] shadow-2xl">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-[#EAECEF] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#E5006D]" />
            <h2 className="font-display text-lg font-bold text-[#111111]">
              আপনার শপিং ব্যাগ
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="p-2 rounded-lg text-[#52525B] hover:text-[#111111] hover:bg-[#F8F8FA] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Itemized List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {items.length === 0 ? (
            <div className="text-center py-16">
              <ShoppingBag className="w-10 h-10 text-[#D4D4D8] mx-auto mb-3" />
              <p className="text-base font-medium text-[#111111] mb-1">
                আপনার ব্যাগ এখনো খালি
              </p>
              <p className="text-sm text-[#52525B]">
                ক্যাটালগ থেকে পছন্দের পণ্য ও রঙ যোগ করুন।
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={`${item.product.id}-${item.selectedColor.name}`}
                className="flex gap-3 p-3 border border-[#EAECEF] rounded-xl bg-white"
              >
                <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#F8F8FA] border border-[#EAECEF] shrink-0">
                  {item.product.images[0] ? (
                    <img
                      src={item.product.images[0]}
                      alt={item.product.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : null}
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111111] truncate">
                        {item.product.name}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5 text-xs text-[#52525B]">
                        <span
                          className="w-3 h-3 rounded-full border border-black/15 inline-block shrink-0"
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
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.product.id, item.selectedColor.name)}
                      aria-label="মুছে ফেলুন"
                      className="p-1 text-[#52525B] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-2">
                    <div className="inline-flex items-center border border-[#EAECEF] rounded-md bg-[#F8F8FA]">
                      <button
                        type="button"
                        aria-label="কমান"
                        onClick={() =>
                          onUpdateQuantity(item.product.id, item.selectedColor.name, -1)
                        }
                        className="p-1.5 hover:bg-white cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-2.5 text-xs font-semibold tabular-nums">
                        {item.quantity.toLocaleString('bn-BD')}
                      </span>
                      <button
                        type="button"
                        aria-label="বাড়ান"
                        onClick={() =>
                          onUpdateQuantity(item.product.id, item.selectedColor.name, 1)
                        }
                        className="p-1.5 hover:bg-white cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <span className="text-sm font-bold text-[#111111] tabular-nums">
                      ৳ {(item.product.price * item.quantity).toLocaleString('bn-BD')}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Drawer Footer */}
        {items.length > 0 && (
          <div className="p-5 border-t border-[#EAECEF] bg-[#F8F8FA] space-y-4">
            <div className="flex items-center justify-between text-base">
              <span className="font-medium text-[#52525B]">সাবটোটাল</span>
              <span className="font-bold text-[#111111] tabular-nums">
                ৳ {subtotal.toLocaleString('bn-BD')}
              </span>
            </div>
            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full py-3 text-sm font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] transition-colors cursor-pointer"
            >
              অর্ডার সম্পন্ন করুন
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
