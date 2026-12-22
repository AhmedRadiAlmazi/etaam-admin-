"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Copy,
  Headphones,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  UserCheck,
  UserX,
  Settings,
  X,
  Download,
} from "lucide-react";
import type {
  SupportChatRecord,
  SupportMessageRecord,
  SupportSettings,
} from "@/types";
import { DEFAULT_SUPPORT_SETTINGS } from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";
import { PrivateSupportImage } from "./PrivateSupportImage";

interface DeviceContext {
  isBanned: boolean;
  bannedUntil: string | null;
  banReason: string;
  publishedCount: number;
  claimedCount: number;
}

const CANNED_REPLIES: { label: string; text: string }[] = [
  {
    label: "ترحيب",
    text: "أهلاً بك في خدمة عملاء إطعام 🌿 كيف يمكننا مساعدتك اليوم؟",
  },
  {
    label: "جاري المتابعة",
    text: "شكراً لتواصلك معنا 🤍 تم استلام ملاحظتك وجاري التحقق منها فوراً، وسنوافيك بالرد قريباً.",
  },
  {
    label: "تم الحل",
    text: "تمت معالجة طلبك بنجاح ✅ نسعد دائماً بخدمتك في منصة إطعام.",
  },
  {
    label: "دعوة للتسجيل",
    text: "يمكنك إنشاء حساب مجاني من صفحة «الإعدادات والسلامة» داخل التطبيق للاستمتاع بمراسلة غير محدودة وحفظ مساهماتك 🌿.",
  },
];

type FilterTab = "all" | "unread" | "open" | "resolved" | "guests";

function formatShortTime(iso: string): string {
  if (!iso) return "";
  try {
    const date = new Date(iso);
    const now = new Date();
    const sameDay = date.toDateString() === now.toDateString();
    return sameDay
      ? date.toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" })
      : date.toLocaleDateString("ar-SA", { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export function SupportManager({
  initialChats,
  supportSettings,
}: {
  initialChats: SupportChatRecord[];
  supportSettings?: SupportSettings;
}) {
  const cfg = { ...DEFAULT_SUPPORT_SETTINGS, ...(supportSettings ?? {}) };
  const [chats, setChats] = useState<SupportChatRecord[]>(initialChats);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialChats[0]?.id ?? null
  );
  const [messages, setMessages] = useState<SupportMessageRecord[]>([]);
  const [deviceCtx, setDeviceCtx] = useState<DeviceContext | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterTab>("all");
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const lastChatIdRef = useRef<string | null>(null);
  const lastMessageIdRef = useRef<string | null>(null);

  const selectedChat = useMemo(
    () => chats.find((c) => c.id === selectedId) ?? null,
    [chats, selectedId]
  );

  const refreshChats = useCallback(async () => {
    try {
      const data = await adminFetch<{ chats: SupportChatRecord[] }>(
        "/api/support"
      );
      if (Array.isArray(data.chats)) {
        setChats(data.chats);
      }
    } catch {
      // silent background refresh
    }
  }, []);

  const loadThread = useCallback(
    async (chatId: string, markRead = true, silent = false) => {
      if (!silent) setLoadingThread(true);
      try {
        const data = await adminFetch<{
          chat: SupportChatRecord;
          device: DeviceContext | null;
          messages: SupportMessageRecord[];
        }>(
          `/api/support/${encodeURIComponent(chatId)}${markRead ? "?markRead=1" : ""}`
        );
        const uniqueMessages = Array.from(
          new Map((data.messages ?? []).map((m) => [m.id, m])).values()
        );
        setMessages(uniqueMessages);
        setDeviceCtx(data.device ?? null);
        if (data.chat) {
          setChats((prev) =>
            prev.map((c) => (c.id === data.chat.id ? data.chat : c))
          );
        }
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof Error ? err.message : "تعذر تحميل تفاصيل المحادثة"
          );
        }
      } finally {
        if (!silent) setLoadingThread(false);
      }
    },
    []
  );

  useEffect(() => {
    if (selectedId) {
      loadThread(selectedId, true, false);
    } else {
      setMessages([]);
      setDeviceCtx(null);
    }
  }, [selectedId, loadThread]);

  // Auto-poll inbox + open conversation every 5 seconds for live WhatsApp-like feel
  useEffect(() => {
    const timer = setInterval(() => {
      refreshChats();
      if (selectedId) {
        loadThread(selectedId, true, true);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [refreshChats, loadThread, selectedId]);

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const latestId = messages.length > 0 ? messages[messages.length - 1].id : null;
    const chatChanged = lastChatIdRef.current !== selectedId;
    const hasNewMessage = latestId !== lastMessageIdRef.current;

    lastChatIdRef.current = selectedId;
    lastMessageIdRef.current = latestId;

    if (chatChanged) {
      el.scrollTop = el.scrollHeight;
      return;
    }

    if (hasNewMessage) {
      const distanceFromBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight;
      if (distanceFromBottom < 180) {
        el.scrollTop = el.scrollHeight;
      }
    }
  }, [messages, selectedId]);

  useEffect(() => {
    if (!previewImageUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewImageUrl(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewImageUrl]);

  const filteredChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chats.filter((c) => {
      if (filter === "unread" && c.unreadByAdmin <= 0) return false;
      if (filter === "open" && c.status !== "open") return false;
      if (filter === "resolved" && c.status !== "resolved") return false;
      if (filter === "guests" && c.hasAccount) return false;
      if (!q) return true;
      return (
        c.userDisplayName.toLowerCase().includes(q) ||
        c.userEmail.toLowerCase().includes(q) ||
        c.deviceId.toLowerCase().includes(q) ||
        c.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [chats, filter, search]);

  const unreadTotal = useMemo(
    () => chats.filter((c) => c.unreadByAdmin > 0).length,
    [chats]
  );

  async function handleSendReply(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!selectedId || !replyText.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const text = replyText.trim();
      const res = await adminFetch<{
        ok: boolean;
        message: SupportMessageRecord;
      }>(`/api/support/${encodeURIComponent(selectedId)}/messages`, {
        method: "POST",
        body: JSON.stringify({ text }),
      });
      setReplyText("");
      if (res.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === res.message.id)
            ? prev
            : [...prev, res.message]
        );
      }
      await refreshChats();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر إرسال الرد");
    } finally {
      setSending(false);
    }
  }

  async function handlePatchChat(patch: {
    status?: "open" | "resolved";
    resetGuestCount?: boolean;
  }) {
    if (!selectedId || updatingStatus) return;
    setUpdatingStatus(true);
    setError(null);
    try {
      await adminFetch(`/api/support/${encodeURIComponent(selectedId)}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      await Promise.all([refreshChats(), loadThread(selectedId, false, true)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحديث المحادثة");
    } finally {
      setUpdatingStatus(false);
    }
  }

  function handleCopyDeviceId(id: string) {
    navigator.clipboard?.writeText(id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  }

  return (
    <div className="space-y-4">
      {/* Service status banner */}
      <div
        className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
          cfg.enabled
            ? "bg-etaam-light/60 border-etaam-primary/25 text-etaam-ink"
            : "bg-etaam-amber-light border-etaam-amber/30 text-etaam-amber"
        }`}
      >
        <div className="flex items-center gap-2 font-semibold">
          <Headphones className="h-4 w-4 shrink-0" />
          <span>
            {cfg.enabled
              ? `خدمة العملاء مفعّلة • الزوار بدون حساب: ${
                  cfg.allowGuestMessages
                    ? cfg.guestMessageLimit > 0
                      ? `مسموح حتى ${cfg.guestMessageLimit} رسائل لكل جهاز (hw_)`
                      : "مسموح بدون حد"
                    : "مغلق (للمسجلين فقط)"
                }`
              : "تنبيه: خدمة العملاء متوقفة حالياً من الإعدادات، ولا يمكن للمستخدمين إرسال رسائل جديدة."}
          </span>
        </div>
        <Link
          href="/settings"
          className="inline-flex items-center gap-1.5 font-bold underline hover:opacity-80"
        >
          <Settings className="h-3.5 w-3.5" />
          <span>تعديل الإعدادات</span>
        </Link>
      </div>

      {error ? (
        <div className="rounded-xl bg-etaam-danger-light border border-etaam-danger/20 px-4 py-2.5 text-sm text-etaam-danger">
          {error}
        </div>
      ) : null}

      {/* WhatsApp-style Split-View */}
      <div className="etaam-card overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] h-[760px] lg:h-[calc(100dvh-250px)] lg:min-h-[540px]">
        {/* Right Column: Chats List */}
        <div className="lg:col-span-4 h-[260px] lg:h-full min-h-0 overflow-hidden border-b lg:border-b-0 lg:border-l border-etaam-border flex flex-col bg-etaam-surface">
          <div className="shrink-0 p-3.5 border-b border-etaam-border space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث بالاسم، الإيميل، أو hw_..."
                  className="etaam-input pr-9 py-2 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={refreshChats}
                title="تحديث القائمة"
                className="h-9 w-9 rounded-xl border border-etaam-border flex items-center justify-center text-etaam-ink-muted hover:text-etaam-primary hover:bg-etaam-canvas transition-colors"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: `الكل (${chats.length})` },
                  { id: "unread", label: `غير مقروء (${unreadTotal})` },
                  { id: "open", label: "مفتوحة" },
                  { id: "guests", label: "زوار" },
                  { id: "resolved", label: "مكتملة" },
                ] as { id: FilterTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    filter === tab.id
                      ? "bg-etaam-primary text-white"
                      : "bg-etaam-canvas text-etaam-ink-muted hover:text-etaam-ink"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-etaam-border/60">
            {filteredChats.length === 0 ? (
              <div className="p-8 text-center text-etaam-ink-muted text-sm space-y-2">
                <MessageCircle className="h-8 w-8 mx-auto opacity-40" />
                <p>لا توجد محادثات مطابقة حالياً</p>
              </div>
            ) : (
              filteredChats.map((chat) => {
                const isSelected = chat.id === selectedId;
                const displayTitle =
                  chat.userDisplayName ||
                  chat.userEmail ||
                  (chat.hasAccount ? "مستخدم مسجّل" : "زائر بدون حساب");
                return (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => setSelectedId(chat.id)}
                    className={`w-full text-right p-3.5 transition-colors flex items-start gap-3 ${
                      isSelected
                        ? "bg-etaam-light/80 border-r-4 border-etaam-primary"
                        : "hover:bg-etaam-canvas/60"
                    }`}
                  >
                    <div
                      className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 text-sm font-bold ${
                        chat.hasAccount
                          ? "bg-etaam-primary/15 text-etaam-primary"
                          : "bg-etaam-amber-light text-etaam-amber"
                      }`}
                    >
                      {chat.hasAccount ? (
                        <UserCheck className="h-5 w-5" />
                      ) : (
                        <UserX className="h-5 w-5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-etaam-ink truncate">
                          {displayTitle}
                        </p>
                        <span className="text-[10px] text-etaam-ink-muted shrink-0">
                          {formatShortTime(chat.lastMessageAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            chat.hasAccount
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {chat.hasAccount
                            ? "مسجّل"
                            : `زائر (${chat.guestMessageCount}${
                                cfg.guestMessageLimit > 0
                                  ? `/${cfg.guestMessageLimit}`
                                  : ""
                              })`}
                        </span>
                        <span className="text-[10px] font-mono text-etaam-ink-muted truncate">
                          {chat.deviceId.slice(0, 14)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-1">
                        <p className="text-xs text-etaam-ink-muted truncate">
                          {chat.lastMessageSender === "admin" ? "أنت: " : ""}
                          {chat.lastMessageText || "بدون رسائل"}
                        </p>
                        {chat.unreadByAdmin > 0 ? (
                          <span className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-etaam-primary text-white text-[10px] font-bold flex items-center justify-center">
                            {chat.unreadByAdmin}
                          </span>
                        ) : chat.status === "resolved" ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Left Column: Active Conversation */}
        <div className="lg:col-span-8 h-[500px] lg:h-full min-h-0 overflow-hidden flex flex-col bg-etaam-canvas/40">
          {!selectedChat ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-etaam-ink-muted space-y-2">
              <Headphones className="h-12 w-12 opacity-30" />
              <p className="font-bold text-etaam-ink">
                اختر محادثة من القائمة للرد عليها
              </p>
              <p className="text-xs max-w-sm">
                كل جهاز (hw_) يملك محادثة واحدة مستمرة مثل واتساب، وعند تسجيل دخول الزائر يتحدث اسمه وإيميله تلقائياً هنا.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="shrink-0 p-4 border-b border-etaam-border bg-etaam-surface flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-sm text-etaam-ink">
                      {selectedChat.userDisplayName ||
                        selectedChat.userEmail ||
                        (selectedChat.hasAccount
                          ? "مستخدم مسجّل"
                          : "زائر بدون حساب")}
                    </h3>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        selectedChat.hasAccount
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {selectedChat.hasAccount
                        ? "حساب مسجّل"
                        : `زائر • ${selectedChat.guestMessageCount} رسالة`}
                    </span>
                    {deviceCtx?.isBanned ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-etaam-danger-light text-etaam-danger inline-flex items-center gap-1">
                        <ShieldAlert className="h-3 w-3" />
                        محظور
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-[11px] text-etaam-ink-muted flex-wrap">
                    {selectedChat.userEmail ? (
                      <span>{selectedChat.userEmail}</span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => handleCopyDeviceId(selectedChat.deviceId)}
                      className="inline-flex items-center gap-1 font-mono hover:text-etaam-primary"
                      title="نسخ معرّف الجهاز"
                    >
                      <Smartphone className="h-3 w-3" />
                      <span>{selectedChat.deviceId}</span>
                      <Copy className="h-3 w-3" />
                      {copiedId ? (
                        <span className="text-emerald-600 font-sans">تم النسخ</span>
                      ) : null}
                    </button>
                    {deviceCtx ? (
                      <span>
                        منشورات: {deviceCtx.publishedCount} • استلامات:{" "}
                        {deviceCtx.claimedCount}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!selectedChat.hasAccount &&
                  selectedChat.guestMessageCount > 0 ? (
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => handlePatchChat({ resetGuestCount: true })}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold border border-etaam-border bg-etaam-canvas hover:bg-etaam-light text-etaam-ink inline-flex items-center gap-1.5"
                      title="السماح للزائر بإرسال رسائل إضافية"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>تصفير عدّاد الزائر</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    disabled={updatingStatus}
                    onClick={() =>
                      handlePatchChat({
                        status:
                          selectedChat.status === "resolved"
                            ? "open"
                            : "resolved",
                      })
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                      selectedChat.status === "resolved"
                        ? "bg-etaam-amber-light text-etaam-amber border border-etaam-amber/30"
                        : "bg-emerald-600 text-white hover:bg-emerald-700"
                    }`}
                  >
                    {selectedChat.status === "resolved" ? (
                      <>
                        <Clock className="h-3.5 w-3.5" />
                        <span>إعادة فتح</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>تحديد كمكتملة</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Messages Feed */}
              <div
                ref={messagesContainerRef}
                className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3"
              >
                {loadingThread ? (
                  <p className="text-center text-xs text-etaam-ink-muted py-8">
                    جاري تحميل المحادثة...
                  </p>
                ) : messages.length === 0 ? (
                  <p className="text-center text-xs text-etaam-ink-muted py-8">
                    لا توجد رسائل في هذه المحادثة بعد.
                  </p>
                ) : (
                  messages.map((msg) => {
                    if (msg.senderRole === "system") {
                      return (
                        <div
                          key={msg.id}
                          className="my-4 flex items-center gap-3"
                        >
                          <div className="flex-1 h-px bg-emerald-500/30" />
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>{msg.text}</span>
                            {msg.createdAt ? (
                              <span className="opacity-75">
                                • {formatShortTime(msg.createdAt)}
                              </span>
                            ) : null}
                          </span>
                          <div className="flex-1 h-px bg-emerald-500/30" />
                        </div>
                      );
                    }
                    const isAdmin = msg.senderRole === "admin";
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isAdmin ? "justify-start" : "justify-end"}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2.5 shadow-sm space-y-1.5 ${
                            isAdmin
                              ? "bg-etaam-primary text-white rounded-tr-sm"
                              : "bg-etaam-surface border border-etaam-border text-etaam-ink rounded-tl-sm"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 text-[10px] opacity-75">
                            <span className="font-bold">
                              {isAdmin
                                ? msg.senderName || "فريق إطعام"
                                : msg.senderName || "المستخدم"}
                            </span>
                            <span>{formatShortTime(msg.createdAt)}</span>
                          </div>

                          {msg.imageUrl ? (
                            <PrivateSupportImage
                              imageUrl={msg.imageUrl}
                              onPreview={(resolved) => setPreviewImageUrl(resolved)}
                            />
                          ) : null}

                          {msg.text ? (
                            <p className="text-sm whitespace-pre-wrap leading-relaxed">
                              {msg.text}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Canned Replies + Composer */}
              <div className="shrink-0 p-3.5 border-t border-etaam-border bg-etaam-surface space-y-2.5">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {CANNED_REPLIES.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => setReplyText(item.text)}
                      className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-etaam-canvas border border-etaam-border text-etaam-ink-muted hover:text-etaam-primary hover:border-etaam-primary/40 transition-colors"
                    >
                      ⚡ {item.label}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSendReply} className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendReply();
                      }
                    }}
                    placeholder="اكتب ردك هنا... (Enter للإرسال، Shift+Enter لسطر جديد)"
                    className="etaam-input flex-1 resize-none py-2.5 text-sm leading-relaxed"
                  />
                  <button
                    type="submit"
                    disabled={sending || !replyText.trim()}
                    className="etaam-btn-primary h-[46px] px-5 shrink-0 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    <span>{sending ? "جاري الإرسال..." : "إرسال"}</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Full-Screen Image Preview Lightbox (works for both data:image URIs & remote URLs) */}
      {previewImageUrl ? (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between gap-2">
              <a
                href={previewImageUrl}
                download={`etaam-support-${Date.now()}.webp`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors"
              >
                <Download className="h-4 w-4" />
                <span>تحميل الصورة</span>
              </a>
              <button
                type="button"
                onClick={() => setPreviewImageUrl(null)}
                aria-label="إغلاق المعاينة"
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewImageUrl}
              alt="معاينة الصورة"
              className="max-h-[80vh] max-w-full rounded-2xl object-contain shadow-2xl border border-white/15"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
