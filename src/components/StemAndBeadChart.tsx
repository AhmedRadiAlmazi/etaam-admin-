"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { MealActivitySeries } from "@/lib/services/admin-data.service";

type RangeKey = "d14" | "d30" | "w13";

const RANGES: { key: RangeKey; label: string }[] = [
  { key: "d14", label: "14 يوم" },
  { key: "d30", label: "30 يوم" },
  { key: "w13", label: "13 أسبوع" },
];

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function StemAndBeadChart({ series }: { series: MealActivitySeries }) {
  const [range, setRange] = useState<RangeKey>("d14");
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const points = series[range];
  const target = series.targets[range];

  const stats = useMemo(() => {
    const totalMeals = points.reduce((acc, p) => acc + p.total, 0);
    const totalClaimed = points.reduce((acc, p) => acc + p.claimed, 0);
    const aboveTargetCount = points.filter((p) => p.total >= target).length;
    const avg = points.length > 0 ? totalMeals / points.length : 0;
    const best = points.reduce(
      (acc, p) => (p.total > acc.total ? p : acc),
      points[0] ?? { key: "", label: "—", fullLabel: "—", total: 0, claimed: 0 }
    );
    const maxVal = Math.max(target * 1.28, ...points.map((p) => p.total), 4);
    return {
      totalMeals,
      totalClaimed,
      aboveTargetCount,
      avg: Number(avg.toFixed(1)),
      best,
      maxVal,
    };
  }, [points, target]);

  const targetPercent = Math.min(90, Math.max(10, (target / stats.maxVal) * 100));
  const activePoint = hoveredKey
    ? points.find((p) => p.key === hoveredKey) ?? null
    : points[points.length - 1] ?? null;

  return (
    <section className="etaam-console-panel p-4 sm:p-7 mb-6">
      {/* Header Row (Exact Ignara Layout) */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3.5 mb-5">
        <div>
          <h3 className="font-display text-[16px] sm:text-[17px] font-bold text-etaam-ink">
            نشاط الوجبات مقابل الهدف
          </h3>
          <p className="text-xs text-etaam-ink-muted mt-0.5">
            كل يوم وكل حاوية — البرتقالي المتوهج يعني تجاوز الهدف
          </p>
        </div>

        {/* Inverted Thumb Segmented Control (Full-width on mobile like Ignara) */}
        <div
          role="tablist"
          aria-label="الفترة الزمنية"
          className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center gap-0.5 p-1 rounded-xl bg-etaam-soft border border-etaam-border"
        >
          {RANGES.map((item) => {
            const active = range === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setRange(item.key);
                  setHoveredKey(null);
                }}
                className={`relative px-3.5 py-2 sm:py-1.5 rounded-lg text-xs font-bold transition-colors text-center ${
                  active
                    ? "text-etaam-on-thumb"
                    : "text-etaam-ink-muted hover:text-etaam-ink"
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="etaamChartRangePill"
                    className="absolute inset-0 rounded-lg etaam-thumb-pill shadow-sm"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                ) : null}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Ignara Inline KPI Summary Strip */}
      <div className="flex flex-wrap items-baseline gap-x-8 gap-y-3 mb-6">
        <div>
          <p className="text-[11px] font-semibold text-etaam-ink-muted">
            إجمالي المنشور
          </p>
          <p className="font-display text-3xl sm:text-[34px] font-extrabold text-etaam-ink tabular-nums leading-tight mt-0.5">
            {stats.totalMeals}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold text-etaam-ink-muted">
            فوق الهدف
          </p>
          <p className="text-sm font-bold text-etaam-ink tabular-nums mt-1">
            {stats.aboveTargetCount}{" "}
            <span className="text-etaam-ink-muted font-medium">
              من {points.length}
            </span>
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold text-etaam-ink-muted flex items-center gap-1.5">
            <span className="inline-block w-3 border-t-2 border-dashed border-etaam-primary" />
            <span>الهدف</span>
          </p>
          <p className="text-sm font-bold text-etaam-ink tabular-nums mt-1">
            {target}{" "}
            <span className="text-etaam-ink-muted font-medium">
              / {range === "w13" ? "أسبوع" : "يوم"}
            </span>
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold text-etaam-ink-muted">
            أعلى فترة
          </p>
          <p className="text-sm font-bold text-etaam-ink tabular-nums mt-1">
            {stats.best.total}{" "}
            <span className="text-etaam-ink-muted font-medium">
              · {stats.best.fullLabel}
            </span>
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold text-etaam-ink-muted">
            المستلم
          </p>
          <p className="text-sm font-bold text-etaam-good tabular-nums mt-1">
            {stats.totalClaimed}
          </p>
        </div>
      </div>

      {/* Stem-and-Bead Plot Area */}
      <div className="pt-2">
        <div className="flex items-center justify-between gap-2 mb-3 min-h-[20px] text-xs">
          {activePoint ? (
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  activePoint.total >= target
                    ? "bg-etaam-primary"
                    : "bg-etaam-ink-muted"
                }`}
              />
              <span className="font-bold text-etaam-ink">
                {activePoint.fullLabel}
              </span>
              <span className="text-etaam-ink-muted tabular-nums">
                {activePoint.total} وجبة منشورة · {activePoint.claimed} مستلمة
              </span>
            </div>
          ) : null}
        </div>

        <div
          dir="ltr"
          className="relative h-[200px] sm:h-[220px] flex items-end gap-1 sm:gap-2 px-1"
        >
          {/* Subtle Horizontal Hairline Grid */}
          {[0, 25, 50, 75].map((pct) => (
            <div
              key={pct}
              style={{ bottom: `${pct}%` }}
              className="pointer-events-none absolute inset-x-0 border-t border-etaam-border"
            />
          ))}

          {/* Dashed Ember Target Line */}
          <div
            style={{ bottom: `${targetPercent}%` }}
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-etaam-primary/70 z-10 flex items-center"
          >
            <span className="-translate-y-1/2 mr-auto bg-etaam-surface border border-etaam-primary/40 text-etaam-accent-text text-[10px] font-bold px-2 py-0.5 rounded-md tabular-nums">
              {target}
            </span>
          </div>

          {points.map((point, idx) => {
            const pct =
              point.total > 0
                ? Math.min(95, Math.max(8, (point.total / stats.maxVal) * 100))
                : 0;
            const beatsTarget = point.total >= target;
            const isActive = activePoint?.key === point.key;
            const showLabel =
              range === "d14" ||
              range === "w13" ||
              idx === 0 ||
              idx === points.length - 1 ||
              idx % 5 === 0;

            return (
              <button
                key={`${range}-${point.key}`}
                type="button"
                onMouseEnter={() => setHoveredKey(point.key)}
                onFocus={() => setHoveredKey(point.key)}
                aria-label={`${point.fullLabel}: ${point.total} وجبة`}
                className="group relative flex-1 h-full flex flex-col items-center justify-end focus:outline-none z-20"
              >
                <div className="relative w-full h-full flex items-end justify-center">
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${pct}%` }}
                    transition={{
                      duration: 0.45,
                      delay: Math.min(idx * 0.015, 0.22),
                      ease: EASE_OUT,
                    }}
                    className="relative flex flex-col items-center justify-start"
                    style={{ width: range === "d30" ? "3px" : "4px" }}
                  >
                    {/* Bead (Hollow gray when below target, Glowing Ember when >= target) */}
                    <motion.span
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{
                        scale: isActive ? 1.32 : 1,
                        opacity: 1,
                      }}
                      transition={{
                        duration: 0.3,
                        delay: Math.min(idx * 0.015 + 0.1, 0.28),
                      }}
                      className={`-mt-1.5 shrink-0 rounded-full transition-shadow ${
                        range === "d30" ? "h-2.5 w-2.5" : "h-3.5 w-3.5"
                      } ${
                        point.total === 0
                          ? "h-2.5 w-2.5 -mt-1 border-2 border-etaam-ink-muted/45 bg-etaam-surface"
                          : beatsTarget
                            ? "bg-etaam-primary ring-2 ring-etaam-surface shadow-[0_0_14px_rgba(240,85,47,0.62)]"
                            : "border-2 border-etaam-ink-muted bg-etaam-surface"
                      }`}
                    />
                    <span
                      className={`w-full flex-1 rounded-full ${
                        point.total === 0
                          ? "bg-transparent"
                          : beatsTarget
                            ? "bg-gradient-to-b from-etaam-primary to-etaam-primary/20"
                            : "bg-etaam-ink-muted/35"
                      }`}
                    />
                  </motion.div>
                </div>

                <span
                  className={`mt-2.5 text-[10.5px] font-semibold tabular-nums whitespace-nowrap transition-colors ${
                    showLabel ? "opacity-100" : "opacity-0"
                  } ${
                    isActive
                      ? "text-etaam-ink"
                      : "text-etaam-ink-muted"
                  }`}
                >
                  {point.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
