import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
} from 'firebase/firestore';
import {
  ExternalLink,
  Search,
  ShieldCheck,
  ShieldOff,
  UserPlus,
  Users,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ADMIN_EMAILS, isAdminEmail } from '../data/starterCatalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile } from '../types';

interface AdminDoc {
  uid: string;
  email: string;
  role: 'admin';
}

interface AdminUsersTabProps {
  currentUid: string;
  onStatusNotice: (message: string) => void;
  onRequestConfirm: (action: {
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  }) => void;
}

const VALID_UID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export function AdminUsersTab({
  currentUid,
  onStatusNotice,
  onRequestConfirm,
}: AdminUsersTabProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [admins, setAdmins] = useState<AdminDoc[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [manualUid, setManualUid] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as UserProfile),
          uid: d.id,
        }));
        setUsers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'users');
      }
    );

    const unsubAdmins = onSnapshot(
      query(collection(db, 'admins'), limit(40)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          uid: d.id,
          ...(d.data() as { email: string; role: 'admin' }),
        }));
        setAdmins(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'admins');
      }
    );

    return () => {
      unsubUsers();
      unsubAdmins();
    };
  }, []);

  const adminUidSet = useMemo(() => new Set(admins.map((a) => a.uid)), [admins]);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.fullName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        (u.uid || '').toLowerCase().includes(q)
    );
  }, [users, searchTerm]);

  const handlePromoteUser = (target: UserProfile) => {
    const cleanEmail = (target.email || '').trim().toLowerCase().slice(0, 120);
    if (!VALID_UID_PATTERN.test(target.uid) || cleanEmail.length < 3) {
      onStatusNotice('ইউজারটির তথ্য সঠিক নয়।');
      return;
    }
    onRequestConfirm({
      title: 'অ্যাডমিন হিসেবে যুক্ত করবেন?',
      description: `${target.fullName || cleanEmail} (${cleanEmail})-কে অ্যাডমিন ক্ষমতা দেওয়া হবে। ইমেইল যাচাই করা থাকলে তিনি ড্যাশবোর্ডে প্রবেশ করতে পারবেন।`,
      confirmLabel: 'অ্যাডমিন বানান',
      onConfirm: async () => {
        await setDoc(doc(db, 'admins', target.uid), {
          email: cleanEmail,
          role: 'admin',
        });
        onStatusNotice(`${cleanEmail}-কে অ্যাডমিন হিসেবে যুক্ত করা হয়েছে।`);
      },
    });
  };

  const handleRevokeAdmin = (uid: string, email: string) => {
    if (uid === currentUid) {
      onStatusNotice('নিজের অ্যাডমিন অ্যাক্সেস অপসারণ করা যাবে না।');
      return;
    }
    onRequestConfirm({
      title: 'অ্যাডমিন ক্ষমতা অপসারণ করবেন?',
      description: `${email} অ্যাকাউন্ট থেকে অতিরিক্ত অ্যাডমিন অ্যাক্সেস সরিয়ে নেওয়া হবে।`,
      confirmLabel: 'অপসারণ করুন',
      onConfirm: async () => {
        await deleteDoc(doc(db, 'admins', uid));
        onStatusNotice(`${email}-এর অ্যাডমিন অ্যাক্সেস অপসারণ করা হয়েছে।`);
      },
    });
  };

  const handleManualAddAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setManualError(null);
    const cleanUid = manualUid.trim();
    const cleanEmail = manualEmail.trim().toLowerCase();

    if (!VALID_UID_PATTERN.test(cleanUid)) {
      setManualError('সঠিক Firebase User UID দিন (শুধু ইংরেজি অক্ষর, সংখ্যা, - বা _)।');
      return;
    }
    if (!cleanEmail.includes('@') || cleanEmail.length < 3 || cleanEmail.length > 120) {
      setManualError('সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }

    setBusy(true);
    try {
      await setDoc(doc(db, 'admins', cleanUid), {
        email: cleanEmail,
        role: 'admin',
      });
      setManualUid('');
      setManualEmail('');
      onStatusNotice(`${cleanEmail}-কে অ্যাডমিন তালিকায় যুক্ত করা হয়েছে।`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `admins/${cleanUid}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Primary Configured Admins */}
      <div className="bg-white border border-[#EAECEF] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#E5006D]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#111111]">
                প্রধান অ্যাডমিন অ্যাকাউন্টসমূহ
              </h2>
              <p className="text-xs text-[#52525B]">
                এই ইমেইলগুলো সিস্টেম ও সিকিউরিটি রুলে স্থায়ীভাবে অ্যাডমিন হিসেবে অনুমোদিত।
              </p>
            </div>
          </div>
          <a
            href="https://console.firebase.google.com/project/imposing-cacao-m5v9p/authentication/users"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#F8F8FA] border border-[#EAECEF] rounded-lg hover:border-[#E5006D] text-[#111111] transition-colors"
          >
            <span>Firebase Users</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#E5006D]" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ADMIN_EMAILS.map((email) => (
            <div
              key={email}
              className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FDF2F7] border border-[#E5006D]/20"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#111111] truncate">{email}</p>
                <p className="text-[11px] text-[#52525B]">
                  পূর্ণ অ্যাডমিন অ্যাক্সেস (ইমেইল যাচাই বা Google লগইন)
                </p>
              </div>
              <span className="px-2.5 py-1 text-[11px] font-semibold bg-[#E5006D] text-white rounded-md shrink-0">
                প্রধান অ্যাডমিন
              </span>
            </div>
          ))}
        </div>

        {admins.length > 0 && (
          <div className="pt-3 border-t border-[#EAECEF] space-y-2.5">
            <p className="text-xs font-semibold text-[#111111]">
              অতিরিক্ত অ্যাডমিন তালিকা ({admins.length.toLocaleString('bn-BD')})
            </p>
            <div className="space-y-2">
              {admins.map((adminDoc) => (
                <div
                  key={adminDoc.uid}
                  className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-[#EAECEF] bg-[#F8F8FA]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111111] truncate">
                      {adminDoc.email}
                    </p>
                    <p className="text-[11px] text-[#52525B] font-mono truncate">
                      UID: {adminDoc.uid}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRevokeAdmin(adminDoc.uid, adminDoc.email)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                  >
                    <ShieldOff className="w-3.5 h-3.5" />
                    <span>অপসারণ করুন</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Registered Users Promotion List */}
      <div className="bg-white border border-[#EAECEF] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#E5006D]" />
            <div>
              <h3 className="font-display text-base font-bold text-[#111111]">
                নিবন্ধিত ব্যবহারকারীগণ ({users.length.toLocaleString('bn-BD')})
              </h3>
              <p className="text-xs text-[#52525B]">
                যেকোনো ব্যবহারকারীকে এক ক্লিকে অ্যাডমিন অ্যাকাউন্টে উন্নীত করুন।
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="নাম, ইমেইল বা ফোন খুঁজুন..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
            />
          </div>
        </div>

        {filteredUsers.length === 0 ? (
          <p className="text-sm text-[#52525B] py-8 text-center">
            কোনো নিবন্ধিত ব্যবহারকারী পাওয়া যায়নি।
          </p>
        ) : (
          <div className="divide-y divide-[#EAECEF] border border-[#EAECEF] rounded-xl overflow-hidden">
            {filteredUsers.map((u) => {
              const primary = isAdminEmail(u.email);
              const assignedAdmin = adminUidSet.has(u.uid);
              return (
                <div
                  key={u.uid}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white hover:bg-[#F8F8FA]/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#FDF2F7] border border-[#E5006D]/20 overflow-hidden flex items-center justify-center shrink-0">
                      {u.photoUrl ? (
                        <img
                          src={u.photoUrl}
                          alt={u.fullName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs font-bold text-[#E5006D]">
                          {(u.fullName || u.email || 'U')[0].toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111111] truncate">
                        {u.fullName || 'নামহীন ব্যবহারকারী'}
                      </p>
                      <p className="text-xs text-[#52525B] truncate">{u.email}</p>
                      <p className="text-[11px] text-[#52525B] tabular-nums">
                        {u.phone || 'ফোন নেই'} · UID: <span className="font-mono">{u.uid.slice(0, 12)}…</span>
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {primary ? (
                      <span className="px-2.5 py-1 text-xs font-semibold bg-[#FDF2F7] text-[#E5006D] border border-[#E5006D]/25 rounded-md">
                        প্রধান অ্যাডমিন
                      </span>
                    ) : assignedAdmin ? (
                      <button
                        type="button"
                        onClick={() => handleRevokeAdmin(u.uid, u.email)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                      >
                        <ShieldOff className="w-3.5 h-3.5" />
                        <span>অ্যাডমিন সরান</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handlePromoteUser(u)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#111111] text-white rounded-lg hover:bg-[#E5006D] transition-colors cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>অ্যাডমিন বানান</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Admin Directly by Firebase UID */}
      <form
        onSubmit={handleManualAddAdmin}
        className="bg-white border border-[#EAECEF] rounded-2xl p-6 space-y-4 max-w-2xl"
      >
        <div className="flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-[#E5006D]" />
          <div>
            <h3 className="font-display text-base font-bold text-[#111111]">
              Firebase UID দিয়ে সরাসরি অ্যাডমিন যুক্ত করুন
            </h3>
            <p className="text-xs text-[#52525B]">
              Firebase Console থেকে যোগ করা ইউজার এখনো স্টোরফ্রন্টে লগইন না করলে তার UID ও ইমেইল দিয়ে এখানে যুক্ত করুন।
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#111111] mb-1">
              Firebase User UID *
            </label>
            <input
              type="text"
              required
              value={manualUid}
              onChange={(e) => setManualUid(e.target.value)}
              placeholder="উদাহরণ: xYz123AbC..."
              className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D] font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#111111] mb-1">
              ইমেইল ঠিকানা *
            </label>
            <input
              type="email"
              required
              value={manualEmail}
              onChange={(e) => setManualEmail(e.target.value)}
              placeholder="user@gmail.com"
              className="w-full px-3 py-2 text-sm border border-[#EAECEF] rounded-lg focus:outline-none focus:border-[#E5006D]"
            />
          </div>
        </div>

        {manualError && <p className="text-xs text-red-600">{manualError}</p>}

        <button
          type="submit"
          disabled={busy}
          className="px-5 py-2.5 text-sm font-semibold bg-[#E5006D] text-white rounded-lg hover:bg-[#C2005B] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {busy ? 'যুক্ত হচ্ছে...' : 'অ্যাডমিন যুক্ত করুন'}
        </button>
      </form>
    </div>
  );
}
