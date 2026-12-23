import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { FESHORA_HERO_IMAGE } from '../data/starterCatalog';
import { Product, Promotion, ShopSettings } from '../types';

interface HeroShowcaseProps {
  promotions: Promotion[];
  latestProducts: Product[];
  settings: ShopSettings;
  onSelectProduct: (product: Product) => void;
  onExploreCatalog: () => void;
}

export function HeroShowcase({
  promotions,
  latestProducts,
  settings,
  onSelectProduct,
  onExploreCatalog,
}: HeroShowcaseProps) {
  const heroPrimarySlide: Promotion = {
    id: 'primary-hero-banner',
    title:
      settings.heroBannerTitle ||
      'আভিজাত্য ও আধুনিকতার সমন্বয়ে FeshoraBD নতুন কালেকশন',
    subtitle:
      settings.heroBannerSubtitle ||
      'বাছাইকৃত থ্রি-পিস, শাড়ি ও লাইফস্টাইল পণ্য — ঘরে বসেই হোম ডেলিভারি অথবা শপ পিকআপ বুকিং সুবিধায়।',
    imageUrl: settings.heroBannerImageUrl || FESHORA_HERO_IMAGE,
    active: true,
  };
  const activePromos: Promotion[] = [
    heroPrimarySlide,
    ...promotions.filter((p) => p.active),
  ];
  const [promoIndex, setPromoIndex] = useState(0);
  const currentPromo = activePromos[promoIndex % activePromos.length];

  const linkedProduct = currentPromo.productId
    ? latestProducts.find((p) => p.id === currentPromo.productId)
    : undefined;

  return (
    <section id="latest-section" className="border-b border-[#EAECEF] bg-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 lg:py-12">
        {/* Top Brand Headline & Slogan Band */}
        <div className="mb-8 pb-6 border-b border-[#EAECEF] flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-[#E5006D] mb-2">
              {settings.heroTagline || 'FeshoraBD · ফ্যাশন · লাইফস্টাইল · আরও অনেক কিছু'}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold text-[#111111] leading-tight">
              {settings.heroHeadline || 'প্রতিদিনের স্টাইল ও আভিজাত্যের আধুনিক ঠিকানা'}
            </h1>
          </div>
          <p className="text-sm sm:text-base font-medium text-[#52525B] md:text-right shrink-0">
            {settings.heroSlogan || '«স্টাইলিশ থাকুন, আনন্দিত থাকুন»'}
          </p>
        </div>

        {/* Primary Featured Ad / Latest News Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#E5006D] mb-2.5">
                {settings.heroBannerLabel || 'সর্বশেষ বিজ্ঞাপন ও নতুন কালেকশন'}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111111] leading-snug mb-3">
                {currentPromo.title}
              </h2>
              {currentPromo.subtitle && (
                <p className="text-sm sm:text-base text-[#52525B] leading-relaxed mb-6">
                  {currentPromo.subtitle}
                </p>
              )}
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    linkedProduct ? onSelectProduct(linkedProduct) : onExploreCatalog()
                  }
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{linkedProduct ? 'পণ্যটি দেখুন ও কিনুন' : 'সকল পণ্য দেখুন'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onExploreCatalog}
                  className="px-5 py-3 text-sm font-medium text-[#111111] border border-[#EAECEF] rounded-lg hover:bg-[#F8F8FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ক্যাটালগ ব্রাউজ করুন
                </button>
              </div>

              {activePromos.length > 1 && (
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    aria-label="আগের বিজ্ঞাপন"
                    onClick={() =>
                      setPromoIndex((prev) => (prev - 1 + activePromos.length) % activePromos.length)
                    }
                    className="p-2 border border-[#EAECEF] rounded-md text-[#52525B] hover:text-[#111111] hover:bg-[#F8F8FA] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs text-[#52525B] tabular-nums">
                    {((promoIndex % activePromos.length) + 1).toLocaleString('bn-BD')} /{' '}
                    {activePromos.length.toLocaleString('bn-BD')}
                  </span>
                  <button
                    type="button"
                    aria-label="পরের বিজ্ঞাপন"
                    onClick={() => setPromoIndex((prev) => (prev + 1) % activePromos.length)}
                    className="p-2 border border-[#EAECEF] rounded-md text-[#52525B] hover:text-[#111111] hover:bg-[#F8F8FA] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative aspect-[16/9] lg:h-full lg:min-h-[320px] w-full overflow-hidden rounded-xl bg-[#F8F8FA] border border-[#EAECEF]">
              <img
                src={currentPromo.imageUrl || FESHORA_HERO_IMAGE}
                alt={currentPromo.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Latest New Arrivals / News Strip */}
        {latestProducts.length > 0 && (
          <div className="mt-10 pt-8 border-t border-[#EAECEF]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold text-[#111111]">
                নতুন আসা পণ্য ও সর্বশেষ আপডেট
              </h2>
              <button
                type="button"
                onClick={onExploreCatalog}
                className="text-sm font-medium text-[#E5006D] hover:underline whitespace-nowrap cursor-pointer"
              >
                সবগুলো দেখুন
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {latestProducts.slice(0, 4).map((product) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="group flex items-center gap-3 p-3 text-left rounded-xl bg-[#F8F8FA] border border-[#EAECEF] hover:border-[#E5006D]/40 transition-colors cursor-pointer"
                >
                  <div className="w-16 h-16 rounded-lg overflow-hidden bg-white border border-[#EAECEF] shrink-0 flex items-center justify-center">
                    {product.images[0] ? (
                      <img
                        src={product.images[0]}
                        alt={product.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    ) : (
                      <Sparkles className="w-5 h-5 text-[#E5006D]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#E5006D] font-medium truncate">
                      {product.adTagline || (product.isNew ? 'নতুন পণ্য' : product.variety)}
                    </p>
                    <p className="text-sm font-semibold text-[#111111] truncate">{product.name}</p>
                    <p className="text-sm font-medium text-[#52525B] tabular-nums">
                      ৳ {product.price.toLocaleString('bn-BD')}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
