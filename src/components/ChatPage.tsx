import { User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { CheckCheck, LogIn, MessageCircle, Phone, Send, ShieldCheck } from 'lucide-react';
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { FESHORA_LOGO_URL } from '../data/starterCatalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ChatMessage, UserProfile } from '../types';

interface ChatPageProps {
  user: User | null;
  profile: UserProfile | null;
  onRequestLogin?: () => void;
}

function formatMessageTime(val: unknown): string {
  if (!val || typeof val !== 'object' || !('toDate' in val)) return '';
  const fn = (val as { toDate?: () => Date }).toDate;
  if (typeof fn !== 'function') return '';
  try {
    return fn().toLocaleTimeString('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ChatPage({ user, profile, onRequestLogin }: ChatPageProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [threadExists, setThreadExists] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!user) {
      setMessages([]);
      setThreadExists(false);
      return;
    }

    const threadRef = doc(db, 'chats', user.uid);
    const unsubThread = onSnapshot(
      threadRef,
      (snap) => {
        setThreadExists(snap.exists());
        if (snap.exists() && snap.data()?.unreadByCustomer === true) {
          void updateDoc(threadRef, {
            unreadByCustomer: false,
            updatedAt: serverTimestamp(),
          });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `chats/${user.uid}`);
      }
    );

    const msgsQuery = query(
      collection(db, 'chats', user.uid, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(60)
    );
    const unsubMsgs = onSnapshot(
      msgsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        }));
        setMessages(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `chats/${user.uid}/messages`);
      }
    );

    return () => {
      unsubThread();
      unsubMsgs();
    };
  }, [user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendMessage = async () => {
    if (!user || !profile) return;
    const cleanText = text.trim();
    if (!cleanText || sending) return;

    setSending(true);
    setErrorMsg(null);
    try {
      const batch = writeBatch(db);
      const threadRef = doc(db, 'chats', user.uid);
      const msgRef = doc(collection(db, 'chats', user.uid, 'messages'));

      if (!threadExists) {
        batch.set(threadRef, {
          customerUid: user.uid,
          customerName: profile.fullName.slice(0, 80),
          customerPhone: (profile.phone || '').slice(0, 25),
          customerPhotoUrl: (profile.photoUrl || '').slice(0, 1200),
          lastMessage: cleanText.slice(0, 500),
          lastSenderRole: 'customer',
          unreadByAdmin: true,
          unreadByCustomer: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(threadRef, {
          customerName: profile.fullName.slice(0, 80),
          customerPhone: (profile.phone || '').slice(0, 25),
          customerPhotoUrl: (profile.photoUrl || '').slice(0, 1200),
          lastMessage: cleanText.slice(0, 500),
          lastSenderRole: 'customer',
          unreadByAdmin: true,
          unreadByCustomer: false,
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(msgRef, {
        senderUid: user.uid,
        senderRole: 'customer',
        senderName: profile.fullName.slice(0, 80),
        text: cleanText.slice(0, 1000),
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setText('');
    } catch (err) {
      setErrorMsg('মেসেজ পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      handleFirestoreError(err, OperationType.WRITE, `chats/${user.uid}`);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  if (!user || !profile) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <div className="bg-white border border-[#EAECEF] rounded-2xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 bg-[#F0F2F5] border-b border-[#EAECEF] flex items-center gap-3">
            <img
              src={FESHORA_LOGO_URL}
              alt="FeshoraBD Admin"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-[#EAECEF] shrink-0"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="font-display text-sm sm:text-base font-bold text-[#111111]">
                  FeshoraBD অ্যাডমিন সাপোর্ট
                </h1>
                <ShieldCheck className="w-4 h-4 text-[#00A884]" />
              </div>
              <p className="text-xs text-[#52525B]">গেস্ট মোড চালু রয়েছে</p>
            </div>
          </div>

          <div
            className="bg-[#EFEAE2] p-8 sm:p-12 flex flex-col items-center justify-center text-center space-y-4"
            style={{
              backgroundImage:
                'radial-gradient(rgba(17, 17, 17, 0.05) 1px, transparent 1px)',
              backgroundSize: '18px 18px',
            }}
          >
            <div className="w-14 h-14 rounded-full bg-white text-[#00A884] flex items-center justify-center shadow-xs">
              <MessageCircle className="w-7 h-7" />
            </div>
            <div className="space-y-1.5 max-w-md bg-white/90 px-5 py-4 rounded-2xl border border-[#EAECEF]">
              <h2 className="text-base font-bold text-[#111111]">
                লাইভ চ্যাটের জন্য লগইন করুন
              </h2>
              <p className="text-xs text-[#52525B] leading-relaxed">
                আপনি এখন গেস্ট মোডে আছেন। পণ্য দেখতে ও অর্ডার করতে লগইন লাগবে না। তবে অ্যাডমিনের সাথে সরাসরি মেসেজে চ্যাট করতে লগইন করুন অথবা নিচের নম্বরে সরাসরি কল করুন।
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {onRequestLogin && (
                <button
                  type="button"
                  onClick={onRequestLogin}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#E5006D] text-white rounded-xl hover:bg-[#C2005B] transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>লগইন করে চ্যাট করুন</span>
                </button>
              )}
              <a
                href="https://wa.me/8801717538596"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#16A34A] text-white rounded-xl hover:bg-[#15803D] transition-colors tabular-nums"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp: 01717538596</span>
              </a>
              <a
                href="tel:01306055063"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#111111] text-white rounded-xl hover:bg-[#00A884] transition-colors tabular-nums"
              >
                <Phone className="w-4 h-4" />
                <span>কল: 01306055063</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex flex-col h-[calc(100vh-8rem)]">
      <div className="flex-1 bg-white border border-[#EAECEF] rounded-2xl overflow-hidden flex flex-col shadow-xs">
        {/* Chat Header */}
        <div className="px-4 py-3 bg-[#F0F2F5] border-b border-[#EAECEF] flex items-center gap-3 shrink-0">
          <img
            src={FESHORA_LOGO_URL}
            alt="FeshoraBD Admin"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-cover border border-[#EAECEF] shrink-0"
          />
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="font-display text-sm sm:text-base font-bold text-[#111111]">
                FeshoraBD অ্যাডমিন সাপোর্ট
              </h1>
              <ShieldCheck className="w-4 h-4 text-[#00A884]" />
            </div>
            <p className="text-xs text-[#52525B]">
              সরাসরি অ্যাডমিনের সাথে কথা বলুন — দ্রুত উত্তর পাবেন
            </p>
          </div>
        </div>

        {/* WhatsApp-style Messages Feed */}
        <div
          className="flex-1 bg-[#EFEAE2] p-4 space-y-2.5 overflow-y-auto"
          style={{
            backgroundImage:
              'radial-gradient(rgba(17, 17, 17, 0.05) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
          }}
        >
          {messages.length === 0 ? (
            <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-4">
              <div className="w-12 h-12 rounded-full bg-white text-[#00A884] flex items-center justify-center mb-3 shadow-xs">
                <MessageCircle className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-[#111111]">
                সরাসরি কথোপকথন শুরু করুন
              </p>
              <p className="text-xs text-[#52525B] mt-1 max-w-sm bg-white/80 px-3 py-2 rounded-xl">
                পণ্যের রঙ, সাইজ বা ডেলিভারি সম্পর্কে জানতে নিচে মেসেজ লিখুন। আপনার মেসেজ সরাসরি অ্যাডমিনের ইনবক্সে চলে যাবে।
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.senderRole === 'customer';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 shadow-xs text-sm leading-relaxed ${
                      isMine
                        ? 'bg-[#D9FDD3] text-[#111B21] rounded-tr-xs'
                        : 'bg-white text-[#111B21] rounded-tl-xs'
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                    <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-[#667781]">
                      <span className="tabular-nums">
                        {formatMessageTime(msg.createdAt) || 'এখন'}
                      </span>
                      {isMine && <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {errorMsg && <p className="text-xs text-red-600 px-3 py-1 bg-white">{errorMsg}</p>}

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="px-3 py-2.5 bg-[#F0F2F5] border-t border-[#EAECEF] flex items-end gap-2 shrink-0"
        >
          <textarea
            rows={1}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="মেসেজ লিখুন..."
            className="flex-1 px-4 py-2.5 text-sm bg-white border border-[#EAECEF] rounded-2xl resize-none max-h-24 focus:outline-none focus:border-[#00A884] text-[#111111]"
          />
          <button
            type="submit"
            disabled={!text.trim() || sending}
            aria-label="মেসেজ পাঠান"
            className="w-10 h-10 rounded-full bg-[#00A884] text-white hover:bg-[#008f70] disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </section>
  );
}
