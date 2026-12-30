import { addDoc, collection, doc, increment, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minus,
  Plus,
  ShoppingBag,
  Star,
  Store,
  ThumbsUp,
  Truck,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { getColorSwatchStyle, isCosmeticsVariety } from '../data/starterCatalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Product, ProductColor, Review, ShopSettings } from '../types';

interface ProductDetailPageProps {
  product: Product;
  allProducts: Product[];
  reviews: Review[];
  settings: ShopSettings;
  onBack: () => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, color: ProductColor, quantity: number) => void;
  onBuyNow: (product: Product, color: ProductColor, quantity: number) => void;
  onReviewAdded: (review: Review) => void;
  onReviewLiked: (reviewId: string) => void;
}

type ReviewSortMode = 'newest' | 'highest' | 'helpful';

const LIKED_STORAGE_KEY = 'feshorabd_liked_reviews';

function readLikedReviewIds(): string[] {
  try {
    const raw = localStorage.getItem(LIKED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function ProductDetailPage({
  product,
  allProducts,
  reviews,
  settings,
  onBack,
  onSelectProduct,
  onAddToCart,
  onBuyNow,
  onReviewAdded,
  onReviewLiked,
}: ProductDetailPageProps) {
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);

  const [reviewSort, setReviewSort] = useState<ReviewSortMode>('newest');
  const [likedIds, setLikedIds] = useState<string[]>(() => readLikedReviewIds());
  const [likingId, setLikingId] = useState<string | null>(null);

  const [reviewerName, setReviewerName] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);

  useEffect(() => {
    setActiveImageIdx(0);
    setSelectedColorIdx(0);
    setQuantity(1);
    setZoomOpen(false);
    setReviewFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [product.id]);

  useEffect(() => {
    if (!zoomOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [zoomOpen]);

  const productReviews = useMemo(() => {
    const list = reviews.filter((r) => r.productId === product.id);
    if (reviewSort === 'highest') {
      return [...list].sort((a, b) => b.rating - a.rating);
    }
    if (reviewSort === 'helpful') {
      return [...list].sort((a, b) => (b.likesCount || 0) - (a.likesCount || 0));
    }
    return list;
  }, [product.id, reviews, reviewSort]);

  const averageRating = useMemo(() => {
    if (productReviews.length === 0) return null;
    const total = productReviews.reduce((acc, r) => acc + r.rating, 0);
    return (total / productReviews.length).toFixed(1);
  }, [productReviews]);

  const ratingBreakdown = useMemo(() => {
    const counts = [0, 0, 0, 0, 0];
    for (const r of productReviews) {
      const idx = Math.min(5, Math.max(1, Math.round(r.rating))) - 1;
      counts[idx] += 1;
    }
    return [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: counts[star - 1],
      percent:
        productReviews.length > 0
          ? Math.round((counts[star - 1] / productReviews.length) * 100)
          : 0,
    }));
  }, [productReviews]);

  const relatedProducts = useMemo(() => {
    const sameVariety = allProducts.filter(
      (p) => p.id !== product.id && p.variety === product.variety
    );
    const others = allProducts.filter(
      (p) => p.id !== product.id && p.variety !== product.variety
    );
    return [...sameVariety, ...others].slice(0, 3);
  }, [allProducts, product.id, product.variety]);

  const images = product.images.length > 0 ? product.images : [''];
  const currentImage = images[activeImageIdx] || images[0];
  const colors =
    product.colors.length > 0
      ? product.colors
      : [{ name: 'ডিফল্ট রঙ', hex: '#111111' }];
  const selectedColor = colors[selectedColorIdx] || colors[0];

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = reviewerName.trim();
    const cleanComment = comment.trim();
    if (cleanName.length < 2 || cleanComment.length < 2) {
      setReviewFeedback('অনুগ্রহ করে আপনার নাম ও মতামত (কমপক্ষে ২ অক্ষর) লিখুন।');
      return;
    }

    setSubmittingReview(true);
    setReviewFeedback(null);
    const path = 'reviews';
    try {
      const docRef = await addDoc(collection(db, path), {
        productId: product.id,
        reviewerName: cleanName.slice(0, 80),
        rating: Math.min(5, Math.max(1, Math.round(rating))),
        comment: cleanComment.slice(0, 800),
        likesCount: 0,
        createdAt: serverTimestamp(),
      });

      onReviewAdded({
        id: docRef.id,
        productId: product.id,
        reviewerName: cleanName.slice(0, 80),
        rating,
        comment: cleanComment.slice(0, 800),
        likesCount: 0,
        createdAtLabel: 'এইমাত্র',
      });
      setReviewerName('');
      setComment('');
      setRating(5);
      setReviewFeedback('আপনার রিভিউ সফলভাবে যুক্ত হয়েছে। ধন্যবাদ!');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, path);
      } catch {
        setReviewFeedback('রিভিউ সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleLikeReview = async (review: Review) => {
    if (likedIds.includes(review.id) || likingId === review.id) return;
    setLikingId(review.id);

    const nextLiked = [...likedIds, review.id];
    setLikedIds(nextLiked);
    try {
      localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(nextLiked));
    } catch {
      // Ignore storage quota errors
    }

    onReviewLiked(review.id);

    if (!review.id.startsWith('rev-')) {
      try {
        await updateDoc(doc(db, 'reviews', review.id), {
          likesCount: increment(1),
        });
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, `reviews/${review.id}`);
        } catch {
          // Keep optimistic UI state on transient failure
        }
      }
    }
    setLikingId(null);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-white">
      {/* Full-Page Top Breadcrumb & Back Bar */}
      <div className="border-b border-[#EAECEF] bg-[#F8F8FA]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#111111] hover:text-[#E5006D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>সকল পণ্যে ফিরে যান</span>
          </button>

          <div className="hidden sm:flex items-center gap-2 text-xs text-[#52525B] truncate">
            <span>হোম</span>
            <span aria-hidden="true">/</span>
            <span>{product.variety}</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#111111] font-medium truncate max-w-xs">{product.name}</span>
          </div>
        </div>
      </div>

      {/* Main Full-Page Product Showcase */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left: Multi-Photo Studio Gallery (7 columns) */}
          <div className="lg:col-span-7 space-y-4">
            <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#F8F8FA] border border-[#EAECEF] group">
              {currentImage ? (
                <img
                  src={currentImage}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-sm text-[#52525B]">
                  ছবি পাওয়া যায়নি
                </div>
              )}

              {/* Previous / Next Photo Controls */}
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="আগের ছবি"
                    onClick={() =>
                      setActiveImageIdx((prev) => (prev - 1 + images.length) % images.length)
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/90 text-[#111111] border border-[#EAECEF] shadow-sm hover:bg-white cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="পরের ছবি"
                    onClick={() => setActiveImageIdx((prev) => (prev + 1) % images.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/90 text-[#111111] border border-[#EAECEF] shadow-sm hover:bg-white cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              {/* Counter + Zoom Trigger */}
              <div className="absolute bottom-3 right-3 flex items-center gap-2">
                {images.length > 1 && (
                  <span className="px-2.5 py-1 text-xs font-medium bg-black/70 text-white rounded-md tabular-nums">
                    {(activeImageIdx + 1).toLocaleString('bn-BD')} /{' '}
                    {images.length.toLocaleString('bn-BD')}
                  </span>
                )}
                {currentImage && (
                  <button
                    type="button"
                    onClick={() => setZoomOpen(true)}
                    aria-label="ছবি বড় করে দেখুন"
                    className="p-2 rounded-md bg-white/90 text-[#111111] border border-[#EAECEF] hover:bg-white cursor-pointer"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Thumbnail Strip */}
            {images.length > 1 && (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-3">
                {images.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`aspect-[4/3] rounded-xl overflow-hidden border transition-all cursor-pointer ${
                      idx === activeImageIdx
                        ? 'border-[#E5006D] ring-2 ring-[#E5006D]/25'
                        : 'border-[#EAECEF] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.name} ছবি ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Sticky Contiguous Purchase Module (5 columns) */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B] mb-2">
                <span>{product.variety}</span>
                <span aria-hidden="true">·</span>
                <span className={product.inStock ? 'text-[#111111] font-medium' : 'text-red-600'}>
                  {product.inStock ? 'স্টকে আছে' : 'স্টক শেষ'}
                </span>
                {averageRating && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a
                      href="#product-reviews"
                      className="inline-flex items-center gap-1 text-[#111111] font-medium tabular-nums hover:text-[#E5006D]"
                    >
                      <Star className="w-3.5 h-3.5 fill-[#E5006D] text-[#E5006D]" />
                      {averageRating} ({productReviews.length.toLocaleString('bn-BD')}টি রিভিউ)
                    </a>
                  </>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111111] leading-snug">
                {product.name}
              </h1>

              {product.adTagline && (
                <p className="text-xs font-medium text-[#E5006D] mt-1.5">{product.adTagline}</p>
              )}

              <p className="text-3xl font-bold text-[#E5006D] tabular-nums mt-3">
                ৳ {product.price.toLocaleString('bn-BD')}
              </p>
            </div>

            <p className="text-sm sm:text-base text-[#52525B] leading-relaxed">
              {product.description}
            </p>

            {/* Color / Cosmetics Shade Selection */}
            <div className="pt-4 border-t border-[#EAECEF]">
              <p className="text-xs font-semibold text-[#111111] mb-2.5">
                {isCosmeticsVariety(product.variety)
                  ? 'পছন্দের শেড / রঙ নির্বাচন করুন:'
                  : 'পছন্দের রঙ নির্বাচন করুন:'}{' '}
                <span className="text-[#E5006D]">{selectedColor.name}</span>
                {colors.length > 1 && (
                  <span className="text-[#52525B] font-normal ml-1.5 tabular-nums">
                    ({colors.length.toLocaleString('bn-BD')}টি{' '}
                    {isCosmeticsVariety(product.variety) ? 'শেড' : 'রঙ'})
                  </span>
                )}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {colors.map((color, idx) => {
                  const active = idx === selectedColorIdx;
                  return (
                    <button
                      key={`${color.name}-${idx}`}
                      type="button"
                      onClick={() => setSelectedColorIdx(idx)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#E5006D] bg-[#FDF2F7] text-[#111111]'
                          : 'border-[#EAECEF] bg-white text-[#52525B] hover:border-[#111111]/30'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                        style={getColorSwatchStyle(color.hex, color.name)}
                      />
                      <span>{color.name}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[#E5006D]" />}
                    </button>
                  );
                })}
              </div>
              {colors.length > 1 && (
                <p className="text-[11px] text-[#52525B] mt-2">
                  একাধিক {isCosmeticsVariety(product.variety) ? 'শেড' : 'রঙ'} নিতে চাইলে একেকটি নির্বাচন করে কার্টে যোগ করুন।
                </p>
              )}
            </div>

            {/* Quantity Stepper */}
            <div className="flex items-center gap-4">
              <span className="text-xs font-semibold text-[#111111]">পরিমাণ:</span>
              <div className="inline-flex items-center border border-[#EAECEF] rounded-lg bg-[#F8F8FA]">
                <button
                  type="button"
                  aria-label="পরিমাণ কমান"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-2.5 text-[#111111] hover:bg-white rounded-l-lg cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-5 text-sm font-semibold text-[#111111] tabular-nums">
                  {quantity.toLocaleString('bn-BD')}
                </span>
                <button
                  type="button"
                  aria-label="পরিমাণ বাড়ান"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  className="p-2.5 text-[#111111] hover:bg-white rounded-r-lg cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Buy Now & Add to Cart Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={!product.inStock}
                onClick={() => onBuyNow(product, selectedColor, quantity)}
                className="px-6 py-3.5 text-sm font-semibold bg-[#E5006D] text-white rounded-xl hover:bg-[#C2005B] disabled:opacity-50 transition-colors cursor-pointer"
              >
                সরাসরি কিনুন (কার্ট ছাড়াই)
              </button>
              <button
                type="button"
                disabled={!product.inStock}
                onClick={() => onAddToCart(product, selectedColor, quantity)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold bg-[#111111] text-white rounded-xl hover:bg-[#27272A] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>কার্টে যোগ করুন</span>
              </button>
            </div>

            {/* Delivery & Pickup Summary */}
            <div className="p-4 rounded-xl bg-[#F8F8FA] border border-[#EAECEF] space-y-2.5 text-xs text-[#52525B]">
              <div className="flex items-start gap-2.5">
                <Truck className="w-4 h-4 text-[#E5006D] shrink-0 mt-0.5" />
                <p className="tabular-nums">
                  হোম ডেলিভারি: ঢাকার ভেতরে ৳ {settings.deliveryChargeInside.toLocaleString('bn-BD')}{' '}
                  · ঢাকার বাইরে ৳ {settings.deliveryChargeOutside.toLocaleString('bn-BD')}
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <Store className="w-4 h-4 text-[#E5006D] shrink-0 mt-0.5" />
                <p>
                  শপ পিকআপ বুকিং (বিনামূল্যে): {settings.pickupAddress} · ফোন:{' '}
                  <a
                    href={`tel:${settings.contactPhone}`}
                    className="font-semibold text-[#111111] hover:text-[#E5006D] tabular-nums"
                  >
                    {settings.contactPhone}
                  </a>
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width Customer Reviews, Star Breakdown & Helpful Likes */}
        <section id="product-reviews" className="mt-14 pt-10 border-t border-[#EAECEF]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left: Rating Summary + Write Review Form (5 columns) */}
            <div className="lg:col-span-5 space-y-6">
              <div className="p-6 rounded-2xl border border-[#EAECEF] bg-white space-y-4">
                <h2 className="font-display text-xl font-bold text-[#111111]">
                  ক্রেতাদের রেটিং ও রিভিউ
                </h2>

                <div className="flex items-center gap-4">
                  <div className="text-4xl font-bold text-[#111111] tabular-nums">
                    {averageRating || '০.০'}
                  </div>
                  <div>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-4 h-4 ${
                            s <= Math.round(Number(averageRating || 0))
                              ? 'fill-[#E5006D] text-[#E5006D]'
                              : 'text-[#E4E4E7]'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-[#52525B] mt-1 tabular-nums">
                      মোট {productReviews.length.toLocaleString('bn-BD')}টি রিভিউয়ের ভিত্তিতে
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-2">
                  {ratingBreakdown.map((row) => (
                    <div key={row.star} className="flex items-center gap-2.5 text-xs">
                      <span className="w-10 text-[#52525B] tabular-nums">
                        {row.star.toLocaleString('bn-BD')} স্টার
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-[#F8F8FA] overflow-hidden border border-[#EAECEF]">
                        <div
                          className="h-full bg-[#E5006D] rounded-full"
                          style={{ width: `${row.percent}%` }}
                        />
                      </div>
                      <span className="w-7 text-right text-[#52525B] tabular-nums">
                        {row.count.toLocaleString('bn-BD')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Write a Review Form */}
              <form
                onSubmit={handleSubmitReview}
                className="bg-[#F8F8FA] border border-[#EAECEF] rounded-2xl p-6 space-y-4"
              >
                <h3 className="font-display text-base font-bold text-[#111111]">
                  আপনার রিভিউ ও রেটিং লিখুন
                </h3>

                <div>
                  <span className="block text-xs font-medium text-[#52525B] mb-1.5">
                    স্টার রেটিং নির্বাচন করুন
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((starValue) => (
                      <button
                        key={starValue}
                        type="button"
                        onClick={() => setRating(starValue)}
                        aria-label={`${starValue} স্টার`}
                        className="p-1 cursor-pointer"
                      >
                        <Star
                          className={`w-6 h-6 transition-colors ${
                            starValue <= rating
                              ? 'fill-[#E5006D] text-[#E5006D]'
                              : 'text-[#D4D4D8]'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs font-semibold text-[#111111] ml-2 tabular-nums">
                      {rating.toLocaleString('bn-BD')}/৫
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#52525B] mb-1">
                    আপনার নাম
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    placeholder="যেমন: নুসরাত জাহান"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#52525B] mb-1">
                    মতামত
                  </label>
                  <textarea
                    required
                    minLength={2}
                    maxLength={800}
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="পণ্যটি সম্পর্কে আপনার অভিজ্ঞতা লিখুন..."
                    className="w-full px-3 py-2 text-sm bg-white border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                  />
                </div>

                {reviewFeedback && (
                  <p className="text-xs font-medium text-[#E5006D]">{reviewFeedback}</p>
                )}

                <button
                  type="submit"
                  disabled={submittingReview}
                  className="w-full py-2.5 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-[#E5006D] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submittingReview ? 'জমা হচ্ছে...' : 'রিভিউ জমা দিন'}
                </button>
              </form>
            </div>

            {/* Right: Reviews List + Sort + Helpful Likes (7 columns) */}
            <div className="lg:col-span-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-lg font-bold text-[#111111]">
                  সকল রিভিউ ({productReviews.length.toLocaleString('bn-BD')})
                </h3>

                <div className="flex items-center gap-1.5">
                  {[
                    { id: 'newest' as ReviewSortMode, label: 'সর্বশেষ' },
                    { id: 'highest' as ReviewSortMode, label: 'সর্বোচ্চ রেটিং' },
                    { id: 'helpful' as ReviewSortMode, label: 'সবচেয়ে সহায়ক' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setReviewSort(opt.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        reviewSort === opt.id
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-[#F8F8FA] text-[#52525B] border-[#EAECEF] hover:text-[#111111]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {productReviews.length === 0 ? (
                <div className="p-10 border border-[#EAECEF] rounded-2xl bg-[#F8F8FA] text-center text-sm text-[#52525B]">
                  এই পণ্যে এখনো কোনো রিভিউ দেওয়া হয়নি। প্রথম রিভিউটি আপনিই দিন!
                </div>
              ) : (
                <div className="space-y-4">
                  {productReviews.map((review) => {
                    const isLiked = likedIds.includes(review.id);
                    const likeCount = review.likesCount || 0;

                    return (
                      <article
                        key={review.id}
                        className="p-5 border border-[#EAECEF] rounded-2xl bg-white space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[#111111]">
                              {review.reviewerName}
                            </p>
                            {review.createdAtLabel && (
                              <p className="text-xs text-[#52525B]">{review.createdAtLabel}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-4 h-4 ${
                                  s <= review.rating
                                    ? 'fill-[#E5006D] text-[#E5006D]'
                                    : 'text-[#E4E4E7]'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        <p className="text-sm text-[#52525B] leading-relaxed">
                          {review.comment}
                        </p>

                        <div className="pt-2 border-t border-[#EAECEF] flex items-center justify-between">
                          <button
                            type="button"
                            disabled={isLiked || likingId === review.id}
                            onClick={() => void handleLikeReview(review)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                              isLiked
                                ? 'border-[#E5006D]/30 bg-[#FDF2F7] text-[#E5006D]'
                                : 'border-[#EAECEF] bg-[#F8F8FA] text-[#52525B] hover:text-[#111111]'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span>{isLiked ? 'সহায়ক লেগেছে' : 'সহায়ক / লাইক'}</span>
                            <span className="tabular-nums">
                              ({likeCount.toLocaleString('bn-BD')})
                            </span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Related Products Section */}
        {relatedProducts.length > 0 && (
          <section className="mt-14 pt-10 border-t border-[#EAECEF]">
            <h2 className="font-display text-xl font-bold text-[#111111] mb-6">
              আরও পছন্দের পণ্য
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {relatedProducts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectProduct(item)}
                  className="group text-left bg-white border border-[#EAECEF] rounded-xl overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all cursor-pointer"
                >
                  <div className="aspect-[4/3] w-full bg-[#F8F8FA] overflow-hidden">
                    {item.images[0] && (
                      <img
                        src={item.images[0]}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    )}
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-[#52525B] mb-1">{item.variety}</p>
                    <p className="font-display text-sm font-semibold text-[#111111] truncate group-hover:text-[#E5006D]">
                      {item.name}
                    </p>
                    <p className="text-sm font-bold text-[#111111] tabular-nums mt-1.5">
                      ৳ {item.price.toLocaleString('bn-BD')}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Fullscreen Image Zoom Lightbox */}
      {zoomOpen && currentImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="বন্ধ করুন"
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={currentImage}
            alt={product.name}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] object-contain rounded-lg"
          />
        </div>
      )}
    </div>
  );
}
