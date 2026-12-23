import { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Phone,
  User as UserIcon,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import { FESHORA_LOGO_URL } from '../data/starterCatalog';
import {
  db,
  handleFirestoreError,
  OperationType,
  signInAdminWithEmail,
  signInAdminWithGoogle,
  signOutAdmin,
  signUpCustomerWithEmail,
} from '../firebase';
import { UserProfile } from '../types';

const FIREBASE_AUTH_PROVIDERS_URL =
  'https://console.firebase.google.com/project/imposing-cacao-m5v9p/authentication/providers';

interface AuthGateProps {
  user: User | null;
  needsProfileCompletion: boolean;
  onProfileReady: (profile: UserProfile) => void;
  onContinueAsGuest?: () => void;
}

function GoogleIcon() {
  return (
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      style={{ display: 'block' }}
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function AuthGate({
  user,
  needsProfileCompletion,
  onProfileReady,
  onContinueAsGuest,
}: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Sign Up & Profile Completion fields
  const [fullName, setFullName] = useState(user?.displayName || '');
  const [signupEmail, setSignupEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignupPass, setShowSignupPass] = useState(false);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [operationNotAllowed, setOperationNotAllowed] = useState(false);

  const handleGoogleAuth = async (autoSaveEnteredProfile = false) => {
    setBusy(true);
    setErrorMsg(null);
    setOperationNotAllowed(false);
    try {
      const { user: googleUser } = await signInAdminWithGoogle();

      if (autoSaveEnteredProfile) {
        const cleanName = (fullName || googleUser.displayName || '').trim();
        const cleanPhone = phone.trim();
        const cleanAddress = address.trim();

        const existingSnap = await getDoc(doc(db, 'users', googleUser.uid));
        if (existingSnap.exists()) {
          onProfileReady(existingSnap.data() as UserProfile);
          return;
        }

        if (cleanName.length >= 2 && cleanPhone.length >= 6 && cleanAddress.length >= 3) {
          const profileDoc: UserProfile = {
            uid: googleUser.uid,
            fullName: cleanName.slice(0, 80),
            email: (googleUser.email || '').slice(0, 120),
            phone: cleanPhone.slice(0, 25),
            address: cleanAddress.slice(0, 400),
            photoUrl: googleUser.photoURL || '',
          };
          await setDoc(doc(db, 'users', googleUser.uid), {
            ...profileDoc,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          onProfileReady(profileDoc);
        }
      }
    } catch {
      setErrorMsg('Google দিয়ে সাইন ইন সম্পন্ন হয়নি। পপ-আপ অনুমতি দিয়ে আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setOperationNotAllowed(false);

    const emailClean = loginEmail.trim();
    if (!emailClean || !loginPassword) {
      setErrorMsg('অনুগ্রহ করে আপনার জিমেইল এবং পাসওয়ার্ড দিন।');
      return;
    }

    setBusy(true);
    try {
      await signInAdminWithEmail(emailClean, loginPassword);
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setOperationNotAllowed(true);
        setErrorMsg(
          'Firebase Authentication-এ ইমেইল ও পাসওয়ার্ড পদ্ধতি এখনো সক্রিয় করা হয়নি। নিচের Google বাটন দিয়ে সাথে সাথে লগইন করুন।'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setErrorMsg('জিমেইল বা পাসওয়ার্ড সঠিক নয়। নতুন হলে "নতুন সাইন আপ" ট্যাব থেকে অ্যাকাউন্ট খুলুন।');
      } else {
        setErrorMsg('লগইন করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setOperationNotAllowed(false);

    const cleanName = fullName.trim();
    const cleanEmail = signupEmail.trim();
    const cleanPhone = phone.trim();
    const cleanAddress = address.trim();

    if (cleanName.length < 2) {
      setErrorMsg('অনুগ্রহ করে আপনার সম্পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।');
      return;
    }
    if (!cleanEmail.includes('@')) {
      setErrorMsg('অনুগ্রহ করে সঠিক জিমেইল / ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (cleanPhone.length < 6) {
      setErrorMsg('অনুগ্রহ করে সঠিক মোবাইল নম্বর লিখুন।');
      return;
    }
    if (cleanAddress.length < 3) {
      setErrorMsg('অনুগ্রহ করে আপনার সম্পূর্ণ ঠিকানা লিখুন।');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মিলছে না।');
      return;
    }

    setBusy(true);
    try {
      const createdUser = await signUpCustomerWithEmail(cleanName, cleanEmail, password);
      const profileDoc: UserProfile = {
        uid: createdUser.uid,
        fullName: cleanName.slice(0, 80),
        email: (createdUser.email || cleanEmail).slice(0, 120),
        phone: cleanPhone.slice(0, 25),
        address: cleanAddress.slice(0, 400),
        photoUrl: createdUser.photoURL || '',
      };
      await setDoc(doc(db, 'users', createdUser.uid), {
        ...profileDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onProfileReady(profileDoc);
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'auth/email-already-in-use') {
        setErrorMsg('এই জিমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা আছে। অনুগ্রহ করে লগইন করুন।');
      } else if (code === 'auth/operation-not-allowed') {
        setOperationNotAllowed(true);
        setErrorMsg(
          'Firebase Authentication-এ ইমেইল/পাসওয়ার্ড সাইন আপ এখনো চালু করা হয়নি। তবে আপনি নিচের বাটনে ক্লিক করে Google দিয়ে সাথে সাথে অ্যাকাউন্ট খুলতে পারবেন (আপনার দেওয়া নাম, নম্বর ও ঠিকানা স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে)।'
        );
      } else if (code === 'auth/weak-password') {
        setErrorMsg('আরও শক্তিশালী পাসওয়ার্ড ব্যবহার করুন (কমপক্ষে ৬ অক্ষর)।');
      } else {
        setErrorMsg('সাইন আপ সম্পন্ন করা যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteGoogleProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);

    const cleanName = (fullName || user.displayName || '').trim();
    const cleanPhone = phone.trim();
    const cleanAddress = address.trim();

    if (cleanName.length < 2) {
      setErrorMsg('অনুগ্রহ করে আপনার সম্পূর্ণ নাম লিখুন।');
      return;
    }
    if (cleanPhone.length < 6) {
      setErrorMsg('অনুগ্রহ করে আপনার সঠিক মোবাইল নম্বর দিন।');
      return;
    }
    if (cleanAddress.length < 3) {
      setErrorMsg('অনুগ্রহ করে আপনার সম্পূর্ণ ঠিকানা দিন।');
      return;
    }

    setBusy(true);
    try {
      const profileDoc: UserProfile = {
        uid: user.uid,
        fullName: cleanName.slice(0, 80),
        email: (user.email || '').slice(0, 120),
        phone: cleanPhone.slice(0, 25),
        address: cleanAddress.slice(0, 400),
        photoUrl: user.photoURL || '',
      };
      await setDoc(doc(db, 'users', user.uid), {
        ...profileDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onProfileReady(profileDoc);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}`);
    } finally {
      setBusy(false);
    }
  };

  const renderOperationNotAllowedNotice = () => {
    if (!operationNotAllowed) return null;
    return (
      <div className="p-3.5 rounded-xl bg-[#FDF2F7] border border-[#E5006D]/25 space-y-2.5 text-xs text-[#111111]">
        <p className="font-semibold text-[#E5006D]">
          ইমেইল/পাসওয়ার্ড চালু নেই — তাৎক্ষণিক সমাধান:
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleGoogleAuth(mode === 'signup')}
          className="w-full py-2.5 px-3 bg-[#E5006D] text-white font-semibold rounded-lg hover:bg-[#C2005B] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {busy
            ? 'সংযুক্ত হচ্ছে...'
            : mode === 'signup'
              ? 'Google দিয়ে সাথে সাথে সাইন আপ করুন'
              : 'Google দিয়ে সাথে সাথে লগইন করুন'}
        </button>
        <div className="pt-1 border-t border-[#E5006D]/15 text-[11px] text-[#52525B] space-y-1">
          <p>
            অ্যাডমিন হলে নিচের লিংকে গিয়ে <strong>Sign-in method &rarr; Email/Password</strong>{' '}
            চালু (Enable) করুন:
          </p>
          <a
            href={FIREBASE_AUTH_PROVIDERS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#E5006D] hover:underline"
          >
            Firebase Console খুলুন <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8F8FA] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-white border border-[#EAECEF] rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-2">
          <img
            src={FESHORA_LOGO_URL}
            alt="FeshoraBD"
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-full object-cover border border-[#EAECEF]"
          />
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#111111]">
              Feshora<span className="text-[#E5006D]">BD</span>
            </h1>
            <p className="text-xs text-[#52525B] mt-0.5">
              স্টাইলিশ থাকুন, আনন্দিত থাকুন · অনলাইন শপিংয়ে স্বাগতম
            </p>
          </div>
        </div>

        {user && needsProfileCompletion ? (
          /* Profile Completion Step after first Google Login */
          <form onSubmit={handleCompleteGoogleProfile} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#FDF2F7] border border-[#E5006D]/20 text-xs text-[#111111]">
              <p className="font-semibold">প্রোফাইল সম্পন্ন করুন</p>
              <p className="text-[#52525B] mt-0.5">
                {user.email} দিয়ে প্রবেশ করেছেন। ডেলিভারি ও অর্ডারের জন্য আপনার মোবাইল নম্বর এবং ঠিকানা যোগ করুন।
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111111] mb-1">
                সম্পূর্ণ নাম *
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="আপনার সম্পূর্ণ নাম"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111111] mb-1">
                মোবাইল নম্বর *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  minLength={6}
                  maxLength={25}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111111] mb-1">
                সম্পূর্ণ ঠিকানা *
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-[#52525B] absolute left-3 top-3" />
                <textarea
                  required
                  rows={2}
                  minLength={3}
                  maxLength={400}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="বাড়ি নং, রোড, এলাকা ও জেলা"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                />
              </div>
            </div>

            {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 text-sm font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {busy ? 'সংরক্ষণ হচ্ছে...' : 'শপে প্রবেশ করুন'}
            </button>

            <button
              type="button"
              onClick={() => void signOutAdmin()}
              className="w-full text-center text-xs text-[#52525B] hover:text-[#111111] cursor-pointer"
            >
              অন্য অ্যাকাউন্ট দিয়ে লগইন করুন
            </button>
          </form>
        ) : (
          <>
            {/* Mode Switcher: Login vs Sign Up */}
            <div className="grid grid-cols-2 p-1 bg-[#F8F8FA] border border-[#EAECEF] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                  setOperationNotAllowed(false);
                }}
                className={`py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[#111111] text-white'
                    : 'text-[#52525B] hover:text-[#111111]'
                }`}
              >
                লগইন
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                  setOperationNotAllowed(false);
                }}
                className={`py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-[#E5006D] text-white'
                    : 'text-[#52525B] hover:text-[#111111]'
                }`}
              >
                নতুন সাইন আপ
              </button>
            </div>

            {mode === 'login' ? (
              <div className="space-y-4">
                <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#111111] mb-1">
                      জিমেইল / ইমেইল *
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="example@gmail.com"
                        className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#111111] mb-1">
                      পাসওয়ার্ড *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showLoginPass ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="আপনার পাসওয়ার্ড"
                        className="w-full pl-9 pr-10 py-2.5 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPass((v) => !v)}
                        aria-label="পাসওয়ার্ড দেখুন বা লুকান"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#52525B] hover:text-[#111111] cursor-pointer"
                      >
                        {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {errorMsg && (
                    <p className="text-xs text-red-600 leading-relaxed">{errorMsg}</p>
                  )}

                  {renderOperationNotAllowedNotice()}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-[#E5006D] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {busy ? 'প্রবেশ করা হচ্ছে...' : 'লগইন করুন'}
                  </button>
                </form>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-[#EAECEF]" />
                  <span className="px-3 text-xs text-[#52525B]">অথবা</span>
                  <div className="flex-grow border-t border-[#EAECEF]" />
                </div>

                {/* Official Google Sign-In Button */}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleAuth(false)}
                  className="gsi-material-button"
                >
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <GoogleIcon />
                    </div>
                    <span className="gsi-material-button-contents">Google দিয়ে প্রবেশ করুন</span>
                  </div>
                </button>
              </div>
            ) : (
              /* New Customer Sign Up Form */
              <div className="space-y-4">
                <form onSubmit={handleSignupSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#111111] mb-1">
                      সম্পূর্ণ নাম *
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="আপনার সম্পূর্ণ নাম"
                        className="w-full pl-9 pr-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#111111] mb-1">
                      জিমেইল / ইমেইল *
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="yourname@gmail.com"
                        className="w-full pl-9 pr-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#111111] mb-1">
                      মোবাইল নম্বর *
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        minLength={6}
                        maxLength={25}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full pl-9 pr-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#111111] mb-1">
                      সম্পূর্ণ ঠিকানা *
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-[#52525B] absolute left-3 top-2.5" />
                      <textarea
                        required
                        rows={2}
                        minLength={3}
                        maxLength={400}
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="বাসা/অফিসের সম্পূর্ণ ঠিকানা ও জেলা"
                        className="w-full pl-9 pr-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#111111] mb-1">
                        পাসওয়ার্ড *
                      </label>
                      <div className="relative">
                        <input
                          type={showSignupPass ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="কমপক্ষে ৬ অক্ষর"
                          className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#111111] mb-1">
                        কনফার্ম পাসওয়ার্ড *
                      </label>
                      <div className="relative">
                        <input
                          type={showSignupPass ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="পুনরায় লিখুন"
                          className="w-full pr-9 pl-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignupPass((v) => !v)}
                          aria-label="পাসওয়ার্ড দেখুন"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#52525B] cursor-pointer"
                        >
                          {showSignupPass ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {errorMsg && (
                    <p className="text-xs text-red-600 leading-relaxed">{errorMsg}</p>
                  )}

                  {renderOperationNotAllowedNotice()}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 text-sm font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {busy ? 'অ্যাকাউন্ট তৈরি হচ্ছে...' : 'সাইন আপ সম্পন্ন করুন'}
                  </button>
                </form>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-[#EAECEF]" />
                  <span className="px-3 text-xs text-[#52525B]">অথবা এক ক্লিকে</span>
                  <div className="flex-grow border-t border-[#EAECEF]" />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleAuth(true)}
                  className="gsi-material-button"
                >
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <GoogleIcon />
                    </div>
                    <span className="gsi-material-button-contents">Google দিয়ে সাইন আপ করুন</span>
                  </div>
                </button>
              </div>
            )}

            {onContinueAsGuest && (
              <div className="pt-3 border-t border-[#EAECEF] text-center space-y-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onContinueAsGuest}
                  className="w-full py-2.5 text-sm font-semibold border border-[#EAECEF] text-[#111111] rounded-xl hover:border-[#111111] hover:bg-[#F8F8FA] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  গেস্ট হিসেবে শপিং করুন
                </button>
                <p className="text-[11px] text-[#52525B]">
                  লগইন ছাড়াই পণ্য দেখতে ও সরাসরি অর্ডার করতে পারবেন
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
