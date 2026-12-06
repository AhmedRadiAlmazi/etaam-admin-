"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Megaphone, Plus, Trash2, CheckCircle2, X } from "lucide-react";
import type { BannerRecord } from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";

const THEME_LABELS: Record<BannerRecord["colorTheme"], string> = {
  emerald: "أخضر إطعام",
  cyan: "أزرق التبريد",
  amber: "عنبر الضيافة",
};

const THEME_GRADIENTS: Record<BannerRecord["colorTheme"], string> = {
  emerald: "from-[#156343] to-[#0E462F]",
  cyan: "from-[#0E7490] to-[#164E63]",
  amber: "from-[#B86B1A] to-[#7C2D12]",
};

export function BannersManager({
  initialBanners,
}: {
  initialBanners: BannerRecord[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [badge, setBadge] = useState("");
  const [colorTheme, setColorTheme] =
    useState<BannerRecord["colorTheme"]>("emerald");
  const [imageUrl, setImageUrl] = useState("");
  const [sortOrder, setSortOrder] = useState("1");
  const [busy, setBusy] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch("/api/banners", {
        method: "POST",
        body: JSON.stringify({
          title,
          body,
          badge,
          colorTheme,
          imageUrl,
          sortOrder: Number(sortOrder),
        }),
      });
      setTitle("");
      setBody("");
      setBadge("");
      setImageUrl("");
      setFeedback("تمت إضافة البنر الإعلاني بنجاح وسيظهر متحركاً في التطبيق.");
      setShowCreateForm(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر إضافة البنر");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(id: string, isActive: boolean) {
    setError(null);
    setBusy(true);
    try {
      await adminFetch("/api/banners", {
        method: "PATCH",
        body: JSON.stringify({ id, isActive }),
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحديث البنر");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setBusy(true);
    try {
      await adminFetch(`/api/banners?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حذف البنر");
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
              البنرات الإعلانية في التطبيق ({initialBanners.length})
            </h2>
            <p className="text-xs text-etaam-ink-muted mt-0.5">
              تظهر البنرات المفعّلة تلقائياً في الشاشة الرئيسية لتطبيق إطعام مع حركة انسيابية جذابة
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="etaam-btn-primary shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>إنشاء بنر إعلاني</span>
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleCreate}
          className="etaam-card p-6 grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="md:col-span-2 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-lg text-etaam-ink">
                إضافة بنر إعلاني جديد للتطبيق
              </h2>
              <p className="text-xs text-etaam-ink-muted mt-0.5">
                تظهر البنرات المفعّلة تلقائياً في الشاشة الرئيسية لتطبيق إطعام مع حركة انسيابية جذابة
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

        <div>
          <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
            عنوان البنر *
          </label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="مثال: افتتاح ثلاجة حي حدة الجديدة"
            className="etaam-input"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
            شارة صغيرة (اختياري)
          </label>
          <input
            value={badge}
            onChange={(e) => setBadge(e.target.value)}
            placeholder="مثال: جديد / مبادرة الحي"
            className="etaam-input"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
            نص الإعلان *
          </label>
          <textarea
            required
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="اكتب نصاً مختصراً وواضحاً يظهر داخل البنر..."
            className="etaam-input"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
            لون البنر
          </label>
          <select
            value={colorTheme}
            onChange={(e) =>
              setColorTheme(e.target.value as BannerRecord["colorTheme"])
            }
            className="etaam-input"
          >
            <option value="emerald">أخضر إطعام</option>
            <option value="cyan">أزرق التبريد</option>
            <option value="amber">عنبر الضيافة</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
            ترتيب الظهور
          </label>
          <input
            type="number"
            min="1"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className="etaam-input tabular-nums"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
            رابط صورة للبنر (اختياري)
          </label>
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://..."
            className="etaam-input"
          />
        </div>

        <div className="md:col-span-2 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowCreateForm(false)}
            className="etaam-btn-secondary"
          >
            إلغاء
          </button>
          <button type="submit" disabled={busy} className="etaam-btn-primary">
            <Plus className="h-4 w-4" />
            <span>{busy ? "جاري النشر..." : "نشر البنر في التطبيق"}</span>
          </button>
        </div>
      </form>
      )}

      {initialBanners.length === 0 ? (
        <div className="etaam-card p-12 text-center text-sm text-etaam-ink-muted flex flex-col items-center gap-2">
          <Megaphone className="h-6 w-6 text-etaam-primary" />
          <span>لا توجد بنرات مضافة بعد. أضف أول بنر ليظهر في تطبيق إطعام.</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {initialBanners.map((b) => (
            <div key={b.id} className="etaam-card p-4 space-y-3">
              <div
                className={`rounded-2xl p-4 text-white bg-gradient-to-bl ${THEME_GRADIENTS[b.colorTheme]}`}
              >
                {b.badge ? (
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/20 mb-2">
                    {b.badge}
                  </span>
                ) : null}
                <h3 className="font-bold text-base">{b.title}</h3>
                <p className="text-xs text-white/90 mt-1 leading-relaxed">
                  {b.body}
                </p>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-etaam-ink-muted">
                  النمط: {THEME_LABELS[b.colorTheme]} • ترتيب #{b.sortOrder}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggle(b.id, !b.isActive)}
                    className={`px-2.5 py-1 rounded-full font-semibold ${
                      b.isActive
                        ? "bg-etaam-light text-etaam-primary"
                        : "bg-etaam-soft text-etaam-ink-muted"
                    }`}
                  >
                    {b.isActive ? "مفعّل" : "مخفي"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDelete(b.id)}
                    className="inline-flex items-center gap-1 text-etaam-danger hover:bg-etaam-danger-light px-2 py-1 rounded-lg"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
