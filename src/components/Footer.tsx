import { ExternalLink, MapPin, Phone, Truck } from 'lucide-react';
import { FESHORA_LOGO_URL } from '../data/starterCatalog';
import { ShopSettings } from '../types';

interface FooterProps {
  settings: ShopSettings;
  isAdmin: boolean;
  onOpenAdmin: () => void;
}

export function Footer({ settings, isAdmin, onOpenAdmin }: FooterProps) {
  return (
    <footer id="pickup-info-section" className="border-t border-[#EAECEF] bg-[#F8F8FA] pb-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Brand Summary */}
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              <img
                src={FESHORA_LOGO_URL}
                alt="FeshoraBD"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border border-[#EAECEF]"
              />
              <div>
                <p className="font-display text-lg font-bold text-[#111111]">
                  Feshora<span className="text-[#E5006D]">BD</span>
                </p>
                <p className="text-xs text-[#52525B]">
                  {settings.heroTagline || 'ফ্যাশন · লাইফস্টাইল · আরও অনেক কিছু'}
                </p>
              </div>
            </div>
            <p className="text-sm text-[#52525B] leading-relaxed">
              {settings.heroSlogan || 'স্টাইলিশ থাকুন, আনন্দিত থাকুন'} — প্রিমিয়াম ফ্যাশন ও লাইফস্টাইল পণ্যে আপনার বিশ্বস্ত অনলাইন শপ।
            </p>
            {settings.facebookUrl && (
              <a
                href={settings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 mt-4 text-sm font-medium text-[#E5006D] hover:underline"
              >
                <span>ফেসবুক পেজ ভিজিট করুন</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          {/* Pickup Booking Point */}
          <div>
            <h3 className="font-display text-sm font-semibold text-[#111111] mb-3 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#E5006D]" />
              <span>শপ পিকআপ ও ২৪/৭ অনলাইন শপ</span>
            </h3>
            <p className="text-sm text-[#52525B] leading-relaxed">{settings.pickupAddress}</p>
            <p className="text-xs text-[#52525B] mt-2">
              পিকআপ সময়: {settings.pickupHours} · অনলাইন অর্ডার ২৪/৭ খোলা
            </p>
          </div>

          {/* Delivery & Contact */}
          <div>
            <h3 className="font-display text-sm font-semibold text-[#111111] mb-3 flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#E5006D]" />
              <span>ডেলিভারি চার্জ ও যোগাযোগ</span>
            </h3>
            <p className="text-xs text-[#52525B] tabular-nums leading-relaxed">
              ডিমলা/নীলফামারী: ৳ {(settings.deliveryChargeDimla ?? 50).toLocaleString('bn-BD')} ·
              ঢাকার ভেতরে: ৳ {settings.deliveryChargeInside.toLocaleString('bn-BD')} · ঢাকার বাইরে: ৳{' '}
              {settings.deliveryChargeOutside.toLocaleString('bn-BD')}
            </p>
            <p className="text-xs text-[#52525B] mt-2 tabular-nums">
              bKash / Nagad (Send Money):{' '}
              <strong className="text-[#111111]">{settings.bkashNumber || '01717538596'}</strong>
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2.5">
              <a
                href={`tel:${settings.contactPhone}`}
                className="inline-flex items-center gap-1.5 text-sm text-[#111111] font-semibold hover:text-[#E5006D] transition-colors tabular-nums"
              >
                <Phone className="w-3.5 h-3.5 text-[#E5006D]" />
                <span>{settings.contactPhone}</span>
              </a>
              <a
                href={`https://wa.me/88${(settings.whatsappNumber || '01717538596').replace(/^88/, '').replace(/\D/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-[#16A34A] font-semibold hover:underline tabular-nums"
              >
                <span>WhatsApp: {settings.whatsappNumber || '01717538596'}</span>
              </a>
            </div>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-[#EAECEF] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#52525B]">
          <p>© {new Date().getFullYear()} FeshoraBD — সর্বস্বত্ব সংরক্ষিত</p>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="hover:text-[#E5006D] transition-colors cursor-pointer"
            >
              অ্যাডমিন শপ ম্যানেজমেন্ট
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
