import { LogIn, ShieldCheck, User as UserIcon } from 'lucide-react';
import { FESHORA_LOGO_URL } from '../data/starterCatalog';
import { UserProfile } from '../types';

interface HeaderProps {
  profile: UserProfile | null;
  isAdmin: boolean;
  onGoHome: () => void;
  onOpenProfile: () => void;
  onOpenAdmin: () => void;
  onRequestLogin?: () => void;
}

export function Header({
  profile,
  isAdmin,
  onGoHome,
  onOpenProfile,
  onOpenAdmin,
  onRequestLogin,
}: HeaderProps) {
  const initials = (profile?.fullName || 'F')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#EAECEF]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        {/* Left: Brand Logo & Wordmark */}
        <button
          type="button"
          onClick={onGoHome}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5006D] rounded-md cursor-pointer"
        >
          <img
            src={FESHORA_LOGO_URL}
            alt="FeshoraBD লোগো"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-full object-cover border border-[#EAECEF] shrink-0"
          />
          <span className="font-display text-lg font-bold tracking-tight text-[#111111]">
            Feshora<span className="text-[#E5006D]">BD</span>
          </span>
        </button>

        {/* Top-Right Corner: Admin shortcut (admin only) + Profile or Guest Login */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              aria-label="অ্যাডমিন ড্যাশবোর্ড"
              title="অ্যাডমিন ড্যাশবোর্ড"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#FDF2F7] text-[#E5006D] border border-[#E5006D]/25 rounded-full hover:bg-[#E5006D] hover:text-white transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">অ্যাডমিন প্যানেল</span>
            </button>
          )}

          {profile ? (
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="আমার প্রোফাইল খুলুন"
              title={profile.fullName || 'আমার প্রোফাইল'}
              className="w-9 h-9 rounded-full border-2 border-[#E5006D]/35 hover:border-[#E5006D] bg-[#FDF2F7] overflow-hidden flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xs font-bold text-[#E5006D] flex items-center justify-center">
                  {initials || <UserIcon className="w-4 h-4" />}
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequestLogin}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#111111] text-white rounded-full hover:bg-[#E5006D] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>লগইন</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
