"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Heart,
  RotateCcw,
  Save,
  Sparkles,
  ShieldAlert,
  CheckCircle2,
  Search,
} from "lucide-react";
import { adminFetch } from "@/lib/utils/admin-fetch";
import {
  DEFAULT_HEARTFELT_MESSAGES,
  HEARTFELT_MESSAGE_META_AR,
  type HeartfeltMessageKey,
  type HeartfeltMessagesMap,
} from "@/types";
import { useAdminFeedback } from "./AdminFeedbackProvider";
import { SearchableSelect } from "./SearchableSelect";

export function HeartfeltMessagesEditor({
  initialMessages,
}: {
  initialMessages: HeartfeltMessagesMap;
}) {
  const router = useRouter();
  const { confirm, toast } = useAdminFeedback();
  const [messages, setMessages] = useState<HeartfeltMessagesMap>(initialMessages);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "enabled" | "disabled">("all");

  const keys = Object.keys(DEFAULT_HEARTFELT_MESSAGES) as HeartfeltMessageKey[];
  const filteredKeys = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return keys.filter((key) => {
      const item = messages[key];
      const meta = HEARTFELT_MESSAGE_META_AR[key];
      if (statusFilter === "enabled" && !item.enabled) return false;
      if (statusFilter === "disabled" && item.enabled) return false;
      if (!q) return true;
      return (
        meta.label.toLowerCase().includes(q) ||
        meta.triggerHint.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q)
      );
    });
  }, [keys, messages, searchQuery, statusFilter]);

  function updateField(
    key: HeartfeltMessageKey,
    patch: Partial<HeartfeltMessagesMap[HeartfeltMessageKey]>
  ) {
    setMessages((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  }

  async function handleSave() {
    setSaving(true);
    try {
      await adminFetch("/api/heartfelt-messages", {
        method: "PUT",
        body: JSON.stringify({ heartfeltMessages: messages }),
      });
      toast.success(
        "تم حفظ الرسائل القلبية",
        "ستصل النصوص الجديدة تلقائياً لمستخدمي تطبيق إطعام."
      );
      router.refresh();
    } catch (err) {
      toast.error(
        "تعذر حفظ التعديلات",
        err instanceof Error ? err.message : "حدث خطأ غير متوقع"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleResetDefaults() {
    const ok = await confirm({
      title: "استعادة النصوص الافتراضية؟",
      description:
        "سيتم استبدال جميع النصوص الحالية بالنصوص الافتراضية الدافئة. يمكنك الضغط على حفظ بعد المعاينة.",
      confirmLabel: "استعادة الافتراضي",
      cancelLabel: "إلغاء",
      tone: "warning",
    });
    if (!ok) return;
    setMessages({ ...DEFAULT_HEARTFELT_MESSAGES });
    toast.info("تمت استعادة النصوص الافتراضية", "اضغط «حفظ جميع الرسائل» لتطبيقها.");
  }

  return (
    <div className="space-y-6">
      <div className="etaam-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-2xl bg-rose-500/12 text-rose-500 flex items-center justify-center shrink-0">
            <Heart className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-bold text-base text-etaam-ink">
              الرسائل القلبية والتلقائية التفاعلية
            </h2>
            <p className="text-xs text-etaam-ink-muted mt-0.5 leading-relaxed">
              تحكّم بنصوص الرسائل الدافئة التي تظهر للمستخدمين عند كل خطوة في
              التطبيق، بالإضافة إلى نص الاعتذار عند الاستعادة والتحذير عند الحذف
              (استخدم <code className="font-mono">{"{title}"}</code> لإدراج اسم
              الوجبة).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={handleResetDefaults}
            className="etaam-btn-secondary text-xs"
          >
            <RotateCcw className="h-4 w-4" />
            <span>استعادة الافتراضي</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="etaam-btn-primary text-xs"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "جاري الحفظ..." : "حفظ جميع الرسائل"}</span>
          </button>
        </div>
      </div>

      <div className="etaam-card p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
        <div className="sm:col-span-8 relative">
          <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث باسم الرسالة، الحدث، العنوان، أو النص..."
            className="etaam-input pr-10"
          />
        </div>
        <div className="sm:col-span-4">
          <SearchableSelect
            value={statusFilter}
            onChange={(val) =>
              setStatusFilter(val as "all" | "enabled" | "disabled")
            }
            options={[
              { value: "all", label: `كل الرسائل (${keys.length})` },
              { value: "enabled", label: "مفعّلة فقط" },
              { value: "disabled", label: "موقوفة فقط" },
            ]}
            ariaLabel="تصفية بحالة الرسالة"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredKeys.map((key) => {
          const meta = HEARTFELT_MESSAGE_META_AR[key];
          const item = messages[key];
          const previewAccent =
            meta.tone === "danger"
              ? "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              : meta.tone === "success"
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-orange-400/35 bg-orange-500/10 text-orange-800 dark:text-orange-200";

          return (
            <div
              key={key}
              className={`etaam-card p-5 space-y-3.5 transition-opacity ${
                item.enabled ? "" : "opacity-65"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-sm text-etaam-ink">
                    {meta.label}
                  </h3>
                  <p className="text-[11px] text-etaam-ink-muted mt-0.5">
                    {meta.triggerHint}
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={(e) =>
                      updateField(key, { enabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-etaam-primary rounded"
                  />
                  <span
                    className={
                      item.enabled
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-etaam-ink-muted"
                    }
                  >
                    {item.enabled ? "مفعّلة" : "معطّلة"}
                  </span>
                </label>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-etaam-ink-muted mb-1">
                    عنوان الرسالة
                  </label>
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) => updateField(key, { title: e.target.value })}
                    className="etaam-input py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-etaam-ink-muted mb-1">
                    نص الرسالة
                  </label>
                  <textarea
                    rows={2}
                    value={item.body}
                    onChange={(e) => updateField(key, { body: e.target.value })}
                    className="etaam-input py-2 text-xs leading-relaxed"
                  />
                </div>
              </div>

              {/* Live Preview */}
              <div
                className={`rounded-2xl border p-3 flex items-start gap-2.5 ${previewAccent}`}
              >
                {meta.tone === "danger" ? (
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                ) : meta.tone === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <Sparkles className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 text-xs">
                  <p className="font-bold">
                    {item.title.replace(/\{title\}/g, "وجبة أرز ودجاج")}
                  </p>
                  <p className="opacity-90 mt-0.5 leading-relaxed">
                    {item.body.replace(/\{title\}/g, "وجبة أرز ودجاج")}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
