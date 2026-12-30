import { Search, ShoppingBag, Star, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  COLOR_FILTER_LABELS,
  ColorFilterOption,
  colorMatchesFilter,
  getColorSwatchStyle,
  isCosmeticsVariety,
  productHasMulticolor,
} from '../data/starterCatalog';
import { Product, ProductColor, Review, SortOption, Variety } from '../types';

interface ProductGridProps {
  products: Product[];
  varieties: Variety[];
  reviews: Review[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedVariety: string;
  onVarietyChange: (variety: string) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAddToCart: (product: Product, color: ProductColor) => void;
  onDirectBuy: (product: Product, color: ProductColor) => void;
}

type PriceRangeFilter = 'all' | 'under_1500' | '1500_3000' | 'above_3000';

export function ProductGrid({
  products,
  varieties,
  reviews,
  searchQuery,
  onSearchChange,
  selectedVariety,
  onVarietyChange,
  sortBy,
  onSortChange,
  onSelectProduct,
  onQuickAddToCart,
  onDirectBuy,
}: ProductGridProps) {
  const [priceRange, setPriceRange] = useState<PriceRangeFilter>('all');
  const [colorFilter, setColorFilter] = useState<ColorFilterOption>('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [cardColorChoice, setCardColorChoice] = useState<Record<string, number>>({});

  const reviewStats = useMemo(() => {
    const map = new Map<string, { sum: number; count: number }>();
    for (const r of reviews) {
      const curr = map.get(r.productId) || { sum: 0, count: 0 };
      curr.sum += Number(r.rating) || 0;
      curr.count += 1;
      map.set(r.productId, curr);
    }
    return map;
  }, [reviews]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedVariety !== 'সবগুলো' && p.variety !== selectedVariety) return false;
      if (inStockOnly && !p.inStock) return false;
      if (colorFilter !== 'all' && !colorMatchesFilter(p.colors, colorFilter)) return false;
      if (priceRange === 'under_1500' && p.price >= 1500) return false;
      if (priceRange === '1500_3000' && (p.price < 1500 || p.price > 3000)) return false;
      if (priceRange === 'above_3000' && p.price <= 3000) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.variety.toLowerCase().includes(q) ||
        p.colors.some((c) => c.name.toLowerCase().includes(q))
      );
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => b.price - a.price);
    }
    return sorted;
  }, [products, searchQuery, selectedVariety, sortBy, priceRange, colorFilter, inStockOnly]);

  return (
    <section id="catalog-section" className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
      {/* Header + Search + Price Range + Sort Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111111]">
            সকল পণ্য কালেকশন
          </h2>
          <p className="text-sm text-[#52525B] mt-1">
            পছন্দের ক্যাটাগরি, দাম ও রঙ নির্বাচন করে সহজেই অর্ডার করুন
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="পণ্য খুঁজুন..."
              aria-label="পণ্য খুঁজুন"
              className="w-full sm:w-56 pl-9 pr-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg text-[#111111] placeholder:text-[#52525B] focus:outline-none focus:border-[#E5006D]"
            />
          </div>

          <select
            value={priceRange}
            onChange={(e) => setPriceRange(e.target.value as PriceRangeFilter)}
            aria-label="দামের পরিসর"
            className="px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg text-[#111111] focus:outline-none focus:border-[#E5006D]"
          >
            <option value="all">সকল দাম</option>
            <option value="under_1500">৳ ১,৫০০-এর নিচে</option>
            <option value="1500_3000">৳ ১,৫০০ – ৳ ৩,০০০</option>
            <option value="above_3000">৳ ৩,০০০-এর উপরে</option>
          </select>

          <select
            value={colorFilter}
            onChange={(e) => setColorFilter(e.target.value as ColorFilterOption)}
            aria-label="রঙ বা শেড অনুযায়ী খুঁজুন"
            className="px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg text-[#111111] focus:outline-none focus:border-[#E5006D]"
          >
            {(Object.keys(COLOR_FILTER_LABELS) as ColorFilterOption[]).map((key) => (
              <option key={key} value={key}>
                {COLOR_FILTER_LABELS[key]}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as SortOption)}
            aria-label="দাম অনুযায়ী সাজান"
            className="px-3 py-2 text-sm bg-[#F8F8FA] border border-[#EAECEF] rounded-lg text-[#111111] focus:outline-none focus:border-[#E5006D]"
          >
            <option value="newest">নতুন পণ্য আগে</option>
            <option value="price_asc">দাম: কম থেকে বেশি</option>
            <option value="price_desc">দাম: বেশি থেকে কম</option>
          </select>

          <button
            type="button"
            onClick={() => setInStockOnly((prev) => !prev)}
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              inStockOnly
                ? 'bg-[#111111] text-white border-[#111111]'
                : 'bg-[#F8F8FA] text-[#52525B] border-[#EAECEF] hover:text-[#111111]'
            }`}
          >
            শুধু স্টকে আছে
          </button>
        </div>
      </div>

      {/* Variety Filter Bar (Interactive Buttons including থ্রি-পিস & expanded categories) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-8">
        <button
          type="button"
          onClick={() => onVarietyChange('সবগুলো')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            selectedVariety === 'সবগুলো'
              ? 'bg-[#111111] text-white'
              : 'bg-[#F8F8FA] text-[#52525B] hover:text-[#111111] border border-[#EAECEF]'
          }`}
        >
          সবগুলো
        </button>
        {varieties.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => onVarietyChange(v.name)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedVariety === v.name
                ? 'bg-[#E5006D] text-white'
                : 'bg-[#F8F8FA] text-[#52525B] hover:text-[#111111] border border-[#EAECEF]'
            }`}
          >
            {v.name}
          </button>
        ))}
      </div>

      {/* 3-Column Uniform Product Grid */}
      {products.length === 0 ? (
        <div className="border border-[#EAECEF] rounded-xl bg-[#F8F8FA] p-12 text-center">
          <p className="text-base font-semibold text-[#111111] mb-2">
            এখনো কোনো পণ্য যুক্ত করা হয়নি
          </p>
          <p className="text-sm text-[#52525B]">
            নতুন কালেকশন খুব শীঘ্রই প্রকাশ করা হবে। অনুগ্রহ করে পরে আবার দেখুন।
          </p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="border border-[#EAECEF] rounded-xl bg-[#F8F8FA] p-12 text-center">
          <p className="text-base font-medium text-[#111111] mb-2">
            কোনো পণ্য পাওয়া যায়নি
          </p>
          <p className="text-sm text-[#52525B] mb-5">
            অনুগ্রহ করে অন্য শব্দ দিয়ে খুঁজুন অথবা ফিল্টার পরিবর্তন করুন।
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onVarietyChange('সবগুলো');
              setPriceRange('all');
              setColorFilter('all');
              setInStockOnly(false);
            }}
            className="px-4 py-2 text-sm font-medium bg-[#111111] text-white rounded-lg hover:bg-[#E5006D] transition-colors cursor-pointer"
          >
            সব ফিল্টার রিসেট করুন
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProducts.map((product) => {
            const stats = reviewStats.get(product.id);
            const avgRating = stats ? (stats.sum / stats.count).toFixed(1) : null;
            const activeColorIdx = cardColorChoice[product.id] ?? 0;
            const selectedColor =
              product.colors[activeColorIdx] ||
              product.colors[0] || { name: 'ডিফল্ট', hex: '#111111' };

            return (
              <article
                key={product.id}
                className="group flex flex-col bg-white border border-[#EAECEF] rounded-xl overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all duration-150"
              >
                <button
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="relative aspect-[4/3] w-full bg-[#F8F8FA] overflow-hidden cursor-pointer text-left"
                >
                  {product.images[0] ? (
                    <img
                      src={product.images[0]}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-sm text-[#52525B]">
                      ছবি নেই
                    </div>
                  )}
                </button>

                <div className="p-4 flex flex-col flex-1 justify-between gap-4">
                  <div>
                    {/* Clean Unboxed Metadata */}
                    <div className="flex items-center justify-between gap-2 text-xs text-[#52525B] mb-1.5">
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <span>{product.variety}</span>
                        {product.isNew && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#E5006D] font-medium">নতুন</span>
                          </>
                        )}
                        {!product.inStock && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>স্টক শেষ</span>
                          </>
                        )}
                      </div>

                      {avgRating && (
                        <span className="inline-flex items-center gap-1 text-[#111111] font-medium tabular-nums shrink-0">
                          <Star className="w-3.5 h-3.5 fill-[#E5006D] text-[#E5006D]" />
                          {avgRating} ({stats?.count.toLocaleString('bn-BD')})
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="text-left w-full cursor-pointer"
                    >
                      <h3 className="font-display text-base font-semibold text-[#111111] group-hover:text-[#E5006D] transition-colors line-clamp-2">
                        {product.name}
                      </h3>
                    </button>

                    {/* Interactive Color / Shade Swatch Preview */}
                    <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                      {product.colors.slice(0, 6).map((color, idx) => (
                        <button
                          key={`${color.name}-${idx}`}
                          type="button"
                          title={color.name}
                          aria-label={`${isCosmeticsVariety(product.variety) ? 'শেড' : 'রঙ'} ${color.name}`}
                          onClick={() =>
                            setCardColorChoice((prev) => ({ ...prev, [product.id]: idx }))
                          }
                          className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
                            idx === activeColorIdx
                              ? 'border-[#E5006D] ring-2 ring-[#E5006D]/30 scale-110'
                              : 'border-black/15'
                          }`}
                          style={getColorSwatchStyle(color.hex, color.name)}
                        />
                      ))}
                      {product.colors.length > 6 && (
                        <span className="text-[11px] font-semibold text-[#52525B] tabular-nums">
                          +{(product.colors.length - 6).toLocaleString('bn-BD')}
                        </span>
                      )}
                      <span className="text-xs text-[#52525B] ml-0.5 truncate max-w-[140px]">
                        {selectedColor.name}
                      </span>
                      {productHasMulticolor(product.colors) && (
                        <span className="text-[10px] font-semibold text-[#E5006D] bg-[#FDF2F7] px-1.5 py-0.5 rounded ml-auto tabular-nums">
                          {product.colors.length >= 2
                            ? `${product.colors.length.toLocaleString('bn-BD')} ${
                                isCosmeticsVariety(product.variety) ? 'শেড' : 'রঙ'
                              }`
                            : 'মাল্টিকালার'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-[#EAECEF]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-[#111111] tabular-nums">
                        ৳ {product.price.toLocaleString('bn-BD')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="text-xs font-medium text-[#52525B] hover:text-[#111111] underline-offset-2 hover:underline transition-colors whitespace-nowrap cursor-pointer"
                      >
                        বিস্তারিত দেখুন
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!product.inStock}
                        onClick={() => onQuickAddToCart(product, selectedColor)}
                        className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold border border-[#111111] text-[#111111] rounded-lg hover:bg-[#F8F8FA] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                        <span>কার্টে যোগ</span>
                      </button>
                      <button
                        type="button"
                        disabled={!product.inStock}
                        onClick={() => onDirectBuy(product, selectedColor)}
                        className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                        <span>সরাসরি কিনুন</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
