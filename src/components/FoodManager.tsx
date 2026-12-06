"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UtensilsCrossed, Flag, Clock } from "lucide-react";
import {
  FOOD_STATUS_LABELS_AR,
  type FoodItemRecord,
  type FoodItemStatus,
} from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";

function formatShortDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("ar-EG", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function FoodManager({
  initialItems,
}: {
  initialItems: FoodItemRecord[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<string>("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visible =
    filter === "all"
      ? initialItems
      : initialItems.filter((item) => item.status === filter);

  async function handleStatusChange(id: string, status: FoodItemStatus) {
    setError(null);
    setBusy(true);
    try {
      await adminFetch("/api/food", {
        method: "PATCH",
        body: JSON.stringify({ id, status }),
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحديث حالة الإعلان");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {error ? (
        <div className="rounded-xl bg-etaam-danger-light border border-etaam-danger/20 px-4 py-3 text-sm text-etaam-danger">
          {error}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {[
          { key: "all", label: `الكل (${initialItems.length})` },
          ...Object.entries(FOOD_STATUS_LABELS_AR).map(([key, label]) => ({
            key,
            label,
          })),
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all active:scale-[0.98] ${
              filter === tab.key
                ? "bg-etaam-primary text-white border-etaam-primary shadow-sm"
                : "bg-etaam-surface text-etaam-ink-muted border-etaam-border hover:bg-etaam-soft hover:text-etaam-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="etaam-card overflow-hidden">
        {visible.length === 0 ? (
          <div className="p-12 flex flex-col items-center justify-center text-center">
            <div className="h-12 w-12 rounded-2xl bg-etaam-canvas text-etaam-primary flex items-center justify-center mb-3">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-etaam-ink">
              لا توجد إعلانات طعام مطابقة حالياً
            </p>
            <p className="text-xs text-etaam-ink-muted mt-1">
              ستظهر الإعلانات الحقيقية هنا فور نشرها من تطبيق إطعام.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-etaam-soft/60 border-b border-etaam-border text-xs font-semibold text-etaam-ink-muted">
                <tr>
                  <th className="py-3.5 px-5">الطعام</th>
                  <th className="py-3.5 px-4">التصنيف</th>
                  <th className="py-3.5 px-4">الحاوية</th>
                  <th className="py-3.5 px-4">النشر / الانتهاء</th>
                  <th className="py-3.5 px-4">البلاغات</th>
                  <th className="py-3.5 px-5">تحديث الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-etaam-border/60">
                {visible.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-etaam-canvas/50 transition-colors"
                  >
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="h-11 w-11 rounded-xl object-cover border border-etaam-border shrink-0"
                          />
                        ) : (
                          <div className="h-11 w-11 rounded-xl bg-etaam-light text-etaam-primary flex items-center justify-center shrink-0">
                            <UtensilsCrossed className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-etaam-ink truncate">
                            {item.title}
                          </p>
                          {item.description ? (
                            <p className="text-xs text-etaam-ink-muted truncate max-w-xs">
                              {item.description}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-etaam-ink-muted">
                      {item.categoryNameAr}
                    </td>
                    <td className="py-3.5 px-4 text-etaam-ink-muted">
                      {item.binName}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-etaam-ink-muted tabular-nums">
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>{formatShortDate(item.publishedAt)}</span>
                      </div>
                      <p className="text-[11px] text-etaam-ink-muted/80 mt-0.5">
                        ينتهي: {formatShortDate(item.expiresAt)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          item.reportCount > 0
                            ? "text-etaam-danger"
                            : "text-etaam-ink-muted"
                        }`}
                      >
                        {item.reportCount > 0 ? (
                          <Flag className="h-3 w-3" />
                        ) : null}
                        {item.reportCount}
                      </span>
                    </td>
                    <td className="py-3.5 px-5">
                      <select
                        disabled={busy}
                        value={item.status}
                        onChange={(e) =>
                          handleStatusChange(
                            item.id,
                            e.target.value as FoodItemStatus
                          )
                        }
                        className="rounded-lg border border-etaam-border bg-etaam-surface px-2.5 py-1.5 text-xs font-medium text-etaam-ink focus:outline-none focus:border-etaam-primary"
                      >
                        {Object.entries(FOOD_STATUS_LABELS_AR).map(
                          ([val, label]) => (
                            <option key={val} value={val}>
                              {label}
                            </option>
                          )
                        )}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
