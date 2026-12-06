"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Send, Trash2, CheckCircle2, Plus, X } from "lucide-react";
import type { BinRecord, NotificationRecord } from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";

export function NotificationsManager({
  initialNotifications,
  bins,
}: {
  initialNotifications: NotificationRecord[];
  bins: BinRecord[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [binId, setBinId] = useState("");
  const [busy, setBusy] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch("/api/notifications", {
        method: "POST",
        body: JSON.stringify({
          title,
          body,
          type: "system",
          binId: binId || null,
        }),
      });
      setTitle("");
      setBody("");
      setBinId("");
      setFeedback("تم نشر الإشعار وحفظه في Firestore بنجاح.");
      setShowCreateForm(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر إرسال الإشعار");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch(`/api/notifications?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حذف الإشعار");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-7">
      {error ? (
        <div className="rounded-xl bg-etaam-danger-light border border-etaam-danger/20 px-4 py-3 text-sm text-etaam-danger">
          {error}
        </div>
      ) : null}
      {feedback ? (
        <div className="rounded-xl bg-etaam-light border border-etaam-primary/20 px-4 py-3 text-sm text-etaam-dark flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-etaam-primary shrink-0" />
          <span>{feedback}</span>
        </div>
      ) : null}

      {!showCreateForm ? (
        <div className="etaam-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="font-bold text-base text-etaam-ink">
              إشعارات المجتمع ({initialNotifications.length})
            </h2>
            <p className="text-xs text-etaam-ink-muted mt-0.5">
              يمكنك توجيه الإشعار لمحيط حاوية محددة (عبر FCM) أو إرساله كتنبيه عام داخل التطبيق
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="etaam-btn-primary shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>إنشاء إشعار جديد</span>
          </button>
        </div>
      ) : (
      <form onSubmit={handleSend} className="etaam-card p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-lg text-etaam-ink">
              إرسال تنبيه أو إشعار للمجتمع
            </h2>
            <p className="text-xs text-etaam-ink-muted mt-0.5">
              يمكنك توجيه الإشعار لمحيط حاوية محددة (عبر FCM) أو إرساله كتنبيه عام داخل التطبيق
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateForm(false)}
            className="etaam-btn-secondary shrink-0 px-3 py-1.5 text-xs"
          >
            <X className="h-4 w-4" />
            <span>إلغاء</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              عنوان الإشعار *
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: تم افتتاح حاوية مبردة جديدة في الحي"
              className="etaam-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              النطاق الجغرافي (اختياري)
            </label>
            <select
              value={binId}
              onChange={(e) => setBinId(e.target.value)}
              className="etaam-input"
            >
              <option value="">إشعار عام لجميع المستخدمين</option>
              {bins.map((bin) => (
                <option key={bin.id} value={bin.id}>
                  محيط: {bin.name} ({bin.city})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
            نص الإشعار *
          </label>
          <textarea
            required
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="اكتب رسالة واضحة ومحترمة لمستخدمي إطعام..."
            className="etaam-input"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowCreateForm(false)}
            className="etaam-btn-secondary"
          >
            إلغاء
          </button>
          <button type="submit" disabled={busy} className="etaam-btn-primary">
            <Send className="h-4 w-4" />
            <span>{busy ? "جاري الإرسال..." : "نشر الإشعار"}</span>
          </button>
        </div>
      </form>
      )}

      <div className="etaam-card overflow-hidden">
        <div className="px-6 py-4 border-b border-etaam-border/70 flex items-center gap-2">
          <Bell className="h-4 w-4 text-etaam-primary" />
          <h3 className="font-bold text-sm text-etaam-ink">
            سجل الإشعارات ({initialNotifications.length})
          </h3>
        </div>

        {initialNotifications.length === 0 ? (
          <div className="p-12 text-center text-sm text-etaam-ink-muted">
            لا توجد إشعارات مسجلة في Firestore حتى الآن.
          </div>
        ) : (
          <div className="divide-y divide-etaam-border/60">
            {initialNotifications.map((item) => (
              <div
                key={item.id}
                className="px-6 py-4 flex items-start justify-between gap-4 hover:bg-etaam-canvas/40 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-sm text-etaam-ink">
                      {item.title}
                    </p>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-etaam-soft text-etaam-ink-muted">
                      {item.targetGeohashPrefix
                        ? `منطقة ${item.targetGeohashPrefix}`
                        : "عام"}
                    </span>
                  </div>
                  <p className="text-xs text-etaam-ink-muted mt-1 leading-relaxed">
                    {item.body}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDelete(item.id)}
                  className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-etaam-danger hover:bg-etaam-danger-light px-2.5 py-1.5 rounded-lg transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>حذف</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
