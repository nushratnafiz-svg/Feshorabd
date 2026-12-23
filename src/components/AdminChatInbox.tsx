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
import {
  ArrowLeft,
  CheckCheck,
  MessageCircle,
  Package,
  Phone,
  Search,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ChatMessage, ChatThread, Product } from '../types';

interface AdminChatInboxProps {
  user: User;
  threads: ChatThread[];
  products: Product[];
}

const QUICK_REPLIES = [
  'আসসালামু আলাইকুম! FeshoraBD-তে স্বাগতম। কীভাবে সাহায্য করতে পারি?',
  'জি, পণ্যটি বর্তমানে আমাদের স্টকে আছে। অর্ডার করতে চাইলে নাম, ঠিকানা ও ফোন নম্বর দিন।',
  'ঢাকার ভেতরে ডেলিভারি চার্জ ৳ ৮০ এবং ঢাকার বাইরে ৳ ১৫০।',
  'ধন্যবাদ! আপনার অর্ডারটি নিশ্চিত করা হয়েছে, শীঘ্রই ডেলিভারি করা হবে।',
];

function formatChatTime(val: unknown): string {
  if (!val || typeof val !== 'object' || !('toDate' in val)) return '';
  const fn = (val as { toDate?: () => Date }).toDate;
  if (typeof fn !== 'function') return '';
  try {
    const date = fn();
    return date.toLocaleTimeString('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatDateLabel(val: unknown): string {
  if (!val || typeof val !== 'object' || !('toDate' in val)) return 'সাম্প্রতিক';
  const fn = (val as { toDate?: () => Date }).toDate;
  if (typeof fn !== 'function') return 'সাম্প্রতিক';
  try {
    const date = fn();
    const today = new Date();
    if (date.toDateString() === today.toDateString()) return 'আজ';
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) return 'গতকাল';
    return date.toLocaleDateString('bn-BD', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'সাম্প্রতিক';
  }
}

export function AdminChatInbox({ user, threads, products }: AdminChatInboxProps) {
  const [selectedChatId, setSelectedChatId] = useState<string | null>(
    threads[0]?.id || null
  );
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterUnreadOnly, setFilterUnreadOnly] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [showQuickReplies, setShowQuickReplies] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selectedChatId && threads.length > 0) {
      setSelectedChatId(threads[0].id);
    }
  }, [selectedChatId, threads]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedChatId) || null,
    [threads, selectedChatId]
  );

  // Listen to messages in selected thread
  useEffect(() => {
    if (!selectedChatId) {
      setMessages([]);
      return;
    }
    const q = query(
      collection(db, 'chats', selectedChatId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(80)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        }));
        setMessages(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `chats/${selectedChatId}/messages`);
      }
    );
    return unsubscribe;
  }, [selectedChatId]);

  // Mark thread read when opened
  useEffect(() => {
    if (selectedChatId && activeThread?.unreadByAdmin) {
      void updateDoc(doc(db, 'chats', selectedChatId), {
        unreadByAdmin: false,
        updatedAt: serverTimestamp(),
      });
    }
  }, [selectedChatId, activeThread?.unreadByAdmin]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedChatId]);

  const filteredThreads = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return threads.filter((t) => {
      if (filterUnreadOnly && !t.unreadByAdmin) return false;
      if (!q) return true;
      return (
        t.customerName.toLowerCase().includes(q) ||
        (t.customerPhone || '').toLowerCase().includes(q) ||
        t.lastMessage.toLowerCase().includes(q)
      );
    });
  }, [threads, searchTerm, filterUnreadOnly]);

  const sendMessageText = async (rawText: string) => {
    const cleanText = rawText.trim();
    if (!selectedChatId || !cleanText || sending) return;
    setSending(true);
    try {
      const batch = writeBatch(db);
      const threadRef = doc(db, 'chats', selectedChatId);
      const msgRef = doc(collection(db, 'chats', selectedChatId, 'messages'));
      batch.update(threadRef, {
        lastMessage: cleanText.slice(0, 500),
        lastSenderRole: 'admin',
        unreadByAdmin: false,
        unreadByCustomer: true,
        updatedAt: serverTimestamp(),
      });
      batch.set(msgRef, {
        senderUid: user.uid,
        senderRole: 'admin',
        senderName: 'FeshoraBD অ্যাডমিন',
        text: cleanText.slice(0, 1000),
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setReplyText('');
      setShowQuickReplies(false);
      setShowProductPicker(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `chats/${selectedChatId}`);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessageText(replyText);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessageText(replyText);
    }
  };

  // Group messages by date label for WhatsApp-like day dividers
  const groupedMessages = useMemo(() => {
    const groups: Array<{ dateLabel: string; items: ChatMessage[] }> = [];
    for (const msg of messages) {
      const label = formatDateLabel(msg.createdAt);
      const lastGroup = groups[groups.length - 1];
      if (!lastGroup || lastGroup.dateLabel !== label) {
        groups.push({ dateLabel: label, items: [msg] });
      } else {
        lastGroup.items.push(msg);
      }
    }
    return groups;
  }, [messages]);

  return (
    <div className="bg-white border border-[#EAECEF] rounded-2xl overflow-hidden shadow-sm h-[calc(100vh-12rem)] min-h-[540px] grid grid-cols-1 lg:grid-cols-12">
      {/* LEFT SIDEBAR: WhatsApp-style Conversation List */}
      <aside
        className={`lg:col-span-4 border-r border-[#EAECEF] flex flex-col bg-white h-full overflow-hidden ${
          mobileShowThread ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {/* Top Search & Filter Bar */}
        <div className="p-3 border-b border-[#EAECEF] space-y-2.5 bg-[#F8F8FA]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#111111]">
              ইনবক্স ({threads.length.toLocaleString('bn-BD')})
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setFilterUnreadOnly(false)}
                className={`px-2.5 py-1 text-xs font-medium rounded-full cursor-pointer transition-colors ${
                  !filterUnreadOnly
                    ? 'bg-[#111111] text-white'
                    : 'bg-white text-[#52525B] border border-[#EAECEF]'
                }`}
              >
                সব
              </button>
              <button
                type="button"
                onClick={() => setFilterUnreadOnly(true)}
                className={`px-2.5 py-1 text-xs font-medium rounded-full cursor-pointer transition-colors ${
                  filterUnreadOnly
                    ? 'bg-[#25D366] text-white'
                    : 'bg-white text-[#52525B] border border-[#EAECEF]'
                }`}
              >
                অপঠিত ({threads.filter((t) => t.unreadByAdmin).length.toLocaleString('bn-BD')})
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="নাম বা ফোন নম্বর দিয়ে খুঁজুন..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#EAECEF] rounded-xl focus:outline-none focus:border-[#00A884]"
            />
          </div>
        </div>

        {/* Thread Rows */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#EAECEF]/70">
          {filteredThreads.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#52525B] space-y-2">
              <MessageCircle className="w-8 h-8 mx-auto text-[#52525B]/50" />
              <p>কোনো চ্যাট পাওয়া যায়নি।</p>
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const isActive = thread.id === selectedChatId;
              const initials = (thread.customerName || 'C')
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0])
                .join('')
                .toUpperCase();

              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => {
                    setSelectedChatId(thread.id);
                    setMobileShowThread(true);
                  }}
                  className={`w-full text-left px-3.5 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                    isActive ? 'bg-[#F0F2F5]' : 'hover:bg-[#F8F8FA]'
                  }`}
                >
                  {/* Customer Avatar */}
                  <div className="w-11 h-11 rounded-full bg-[#FDF2F7] border border-[#EAECEF] overflow-hidden flex items-center justify-center shrink-0">
                    {thread.customerPhotoUrl ? (
                      <img
                        src={thread.customerPhotoUrl}
                        alt={thread.customerName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xs font-bold text-[#E5006D]">{initials}</span>
                    )}
                  </div>

                  {/* Summary */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#111111] truncate">
                        {thread.customerName}
                      </p>
                      <span
                        className={`text-[11px] shrink-0 tabular-nums ${
                          thread.unreadByAdmin
                            ? 'text-[#00A884] font-semibold'
                            : 'text-[#52525B]'
                        }`}
                      >
                        {formatChatTime(thread.updatedAt)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs text-[#52525B] truncate flex items-center gap-1">
                        {thread.lastSenderRole === 'admin' && (
                          <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB] shrink-0" />
                        )}
                        <span className="truncate">{thread.lastMessage}</span>
                      </p>
                      {thread.unreadByAdmin && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#25D366] shrink-0" />
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* RIGHT PANE: WhatsApp-style Chat Window */}
      <div
        className={`lg:col-span-8 flex flex-col h-full overflow-hidden ${
          !mobileShowThread ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {!activeThread ? (
          <div className="flex-1 bg-[#F0F2F5] flex flex-col items-center justify-center text-center p-8 space-y-3">
            <div className="w-16 h-16 rounded-full bg-white border border-[#EAECEF] flex items-center justify-center text-[#00A884] shadow-sm">
              <MessageCircle className="w-8 h-8" />
            </div>
            <h3 className="font-display text-lg font-bold text-[#111111]">
              FeshoraBD অ্যাডমিন চ্যাট ইনবক্স
            </h3>
            <p className="text-xs text-[#52525B] max-w-sm">
              বাম পাশ থেকে যেকোনো ক্রেতার নাম নির্বাচন করে তাৎক্ষণিকভাবে WhatsApp-এর মতো উত্তর দিন, কুইক রিপ্লাই বা পণ্যের তথ্য শেয়ার করুন।
            </p>
          </div>
        ) : (
          <>
            {/* Top Customer Header */}
            <div className="px-4 py-3 bg-[#F0F2F5] border-b border-[#EAECEF] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="তালিকায় ফিরুন"
                  className="lg:hidden p-1.5 rounded-lg text-[#111111] hover:bg-white cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                <div className="w-10 h-10 rounded-full bg-white border border-[#EAECEF] overflow-hidden flex items-center justify-center shrink-0">
                  {activeThread.customerPhotoUrl ? (
                    <img
                      src={activeThread.customerPhotoUrl}
                      alt={activeThread.customerName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs font-bold text-[#E5006D]">
                      {activeThread.customerName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#111111] truncate">
                    {activeThread.customerName}
                  </p>
                  <p className="text-xs text-[#52525B] tabular-nums">
                    {activeThread.customerPhone || 'ক্রেতা অ্যাকাউন্ট'}
                  </p>
                </div>
              </div>

              {activeThread.customerPhone && (
                <a
                  href={`tel:${activeThread.customerPhone}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#EAECEF] text-[#111111] rounded-full hover:border-[#00A884] transition-colors shrink-0"
                >
                  <Phone className="w-3.5 h-3.5 text-[#00A884]" />
                  <span className="hidden sm:inline tabular-nums">{activeThread.customerPhone}</span>
                </a>
              )}
            </div>

            {/* WhatsApp-style Message Canvas */}
            <div
              className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4 bg-[#EFEAE2]"
              style={{
                backgroundImage:
                  'radial-gradient(rgba(17, 17, 17, 0.05) 1px, transparent 1px)',
                backgroundSize: '18px 18px',
              }}
            >
              {groupedMessages.map((group) => (
                <div key={group.dateLabel} className="space-y-2.5">
                  <div className="flex justify-center">
                    <span className="px-3 py-1 text-[11px] font-medium bg-white/90 text-[#52525B] rounded-lg shadow-xs">
                      {group.dateLabel}
                    </span>
                  </div>

                  {group.items.map((msg) => {
                    const isAdminMsg = msg.senderRole === 'admin';
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isAdminMsg ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`relative max-w-[82%] sm:max-w-[70%] px-3.5 py-2 rounded-2xl shadow-xs text-sm leading-relaxed ${
                            isAdminMsg
                              ? 'bg-[#D9FDD3] text-[#111B21] rounded-tr-xs'
                              : 'bg-white text-[#111B21] rounded-tl-xs'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words pr-2">{msg.text}</p>
                          <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-[#667781]">
                            <span className="tabular-nums">
                              {formatChatTime(msg.createdAt) || 'এখন'}
                            </span>
                            {isAdminMsg && (
                              <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            {/* Optional Quick Replies Drawer */}
            {showQuickReplies && (
              <div className="px-3 py-2.5 bg-[#F8F8FA] border-t border-[#EAECEF] space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#111111]">
                  <span>দ্রুত উত্তর (Quick Replies)</span>
                  <button
                    type="button"
                    onClick={() => setShowQuickReplies(false)}
                    className="text-[#52525B] hover:text-[#111111] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_REPLIES.map((qr, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setReplyText(qr);
                        setShowQuickReplies(false);
                      }}
                      className="text-left text-xs px-2.5 py-1.5 bg-white border border-[#EAECEF] rounded-lg hover:border-[#00A884] text-[#111111] cursor-pointer"
                    >
                      {qr}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Optional Product Link Picker Drawer */}
            {showProductPicker && (
              <div className="px-3 py-2.5 bg-[#F8F8FA] border-t border-[#EAECEF] space-y-2 max-h-44 overflow-y-auto">
                <div className="flex items-center justify-between text-xs font-semibold text-[#111111]">
                  <span>পণ্য তথ্য পাঠান</span>
                  <button
                    type="button"
                    onClick={() => setShowProductPicker(false)}
                    className="text-[#52525B] hover:text-[#111111] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {products.slice(0, 8).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        void sendMessageText(
                          `🛍️ ${p.name}\nদাম: ৳ ${p.price.toLocaleString('bn-BD')}\nক্যাটাগরি: ${p.variety}\nস্টক: ${
                            p.inStock ? 'আছে' : 'শেষ'
                          }`
                        )
                      }
                      className="flex items-center gap-2 p-2 bg-white border border-[#EAECEF] rounded-lg hover:border-[#E5006D] text-left cursor-pointer"
                    >
                      {p.images[0] && (
                        <img
                          src={p.images[0]}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded object-cover shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#111111] truncate">
                          {p.name}
                        </p>
                        <p className="text-[11px] text-[#E5006D] tabular-nums">
                          ৳ {p.price.toLocaleString('bn-BD')}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* WhatsApp-style Bottom Composer */}
            <form
              onSubmit={handleSubmit}
              className="px-3 py-2.5 bg-[#F0F2F5] border-t border-[#EAECEF] flex items-end gap-2 shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  setShowQuickReplies((v) => !v);
                  setShowProductPicker(false);
                }}
                title="দ্রুত উত্তর"
                aria-label="দ্রুত উত্তর"
                className={`p-2.5 rounded-full transition-colors cursor-pointer shrink-0 ${
                  showQuickReplies
                    ? 'bg-[#00A884] text-white'
                    : 'bg-white text-[#52525B] hover:text-[#111111]'
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowProductPicker((v) => !v);
                  setShowQuickReplies(false);
                }}
                title="পণ্যের তথ্য শেয়ার করুন"
                aria-label="পণ্যের তথ্য শেয়ার করুন"
                className={`p-2.5 rounded-full transition-colors cursor-pointer shrink-0 ${
                  showProductPicker
                    ? 'bg-[#E5006D] text-white'
                    : 'bg-white text-[#52525B] hover:text-[#111111]'
                }`}
              >
                <Package className="w-4 h-4" />
              </button>

              <textarea
                rows={1}
                maxLength={1000}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="মেসেজ লিখুন... (Enter চাপলে যাবে)"
                className="flex-1 px-4 py-2.5 text-sm bg-white border border-[#EAECEF] rounded-2xl resize-none max-h-28 focus:outline-none focus:border-[#00A884]"
              />

              <button
                type="submit"
                disabled={!replyText.trim() || sending}
                aria-label="পাঠান"
                className="w-10 h-10 rounded-full bg-[#00A884] text-white hover:bg-[#008f70] disabled:opacity-40 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
