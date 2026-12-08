"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  FileSpreadsheet,
  FileText,
  Flame,
  MapPin,
  Printer,
  Sparkles,
  TrendingUp,
  Search,
} from "lucide-react";
import type {
  BinRecord,
  FoodItemRecord,
  NeighborhoodHeatMetric,
  PartnerRecord,
} from "@/types";
import type { HeatmapMode } from "./NeighborhoodHeatmap";
import { SearchableSelect } from "./SearchableSelect";

const NeighborhoodHeatmap = dynamic(
  () => import("./NeighborhoodHeatmap").then((mod) => mod.NeighborhoodHeatmap),
  {
    ssr: false,
    loading: () => (
      <div className="h-[380px] w-full rounded-2xl bg-etaam-soft/70 animate-pulse flex items-center justify-center text-xs font-semibold text-etaam-ink-muted">
        جاري تحميل الخريطة الحرارية...
      </div>
    ),
  }
);

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeXml(text: string): string {
  return escapeHtml(text).replace(/'/g, "&apos;");
}

function csvCell(val: string | number): string {
  const s = String(val).replace(/"/g, '""');
  return `"${s}"`;
}

function formatMonthLabelAr(ym: string): string {
  if (ym === "all") return "جميع الأشهر (إجمالي)";
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Intl.DateTimeFormat("ar-SA", {
    year: "numeric",
    month: "long",
  }).format(new Date(y, m - 1, 1));
}

export function ImpactAnalyticsView({
  bins,
  items,
  partners,
}: {
  bins: BinRecord[];
  items: FoodItemRecord[];
  partners: PartnerRecord[];
}) {
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [heatMode, setHeatMode] = useState<HeatmapMode>("demand");
  const [neighborhoodSearch, setNeighborhoodSearch] = useState("");

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    items.forEach((it) => {
      const iso = it.publishedAt;
      if (iso && iso.length >= 7) {
        set.add(iso.slice(0, 7));
      }
    });
    return Array.from(set).sort().reverse();
  }, [items]);

  const filteredItems = useMemo(() => {
    if (selectedMonth === "all") return items;
    return items.filter((it) => it.publishedAt.startsWith(selectedMonth));
  }, [items, selectedMonth]);

  const summary = useMemo(() => {
    const totalPublished = filteredItems.length;
    const totalClaimed = filteredItems.filter((i) => i.status === "claimed").length;
    const totalAvailable = filteredItems.filter((i) => i.status === "available").length;
    const totalExpired = filteredItems.filter((i) => i.status === "expired").length;
    const rescueRate =
      totalPublished > 0 ? Math.round((totalClaimed / totalPublished) * 100) : 0;
    const estimatedKgSaved = Number((totalClaimed * 0.5).toFixed(1));
    const verifiedPartners = partners.filter((p) => p.isVerified && p.isActive).length;
    return {
      totalPublished,
      totalClaimed,
      totalAvailable,
      totalExpired,
      rescueRate,
      estimatedKgSaved,
      verifiedPartners,
    };
  }, [filteredItems, partners]);

  const neighborhoodMetrics = useMemo<NeighborhoodHeatMetric[]>(() => {
    const binById = new Map<string, BinRecord>();
    bins.forEach((b) => binById.set(b.id, b));

    const map = new Map<
      string,
      {
        neighborhood: string;
        city: string;
        latSum: number;
        lngSum: number;
        coordCount: number;
        binCount: number;
        cooledBinCount: number;
        totalPublished: number;
        totalClaimed: number;
        availableNow: number;
        expiredCount: number;
      }
    >();

    const ensureEntry = (neighborhood: string, city: string) => {
      const cleanN = neighborhood.trim() || "حي غير محدد";
      const cleanC = city.trim();
      const key = `${cleanC}::${cleanN}`;
      const existing = map.get(key) ?? {
        neighborhood: cleanN,
        city: cleanC,
        latSum: 0,
        lngSum: 0,
        coordCount: 0,
        binCount: 0,
        cooledBinCount: 0,
        totalPublished: 0,
        totalClaimed: 0,
        availableNow: 0,
        expiredCount: 0,
      };
      map.set(key, existing);
      return existing;
    };

    bins.forEach((b) => {
      const entry = ensureEntry(b.neighborhood || b.name, b.city);
      entry.binCount += 1;
      if (b.hasCooling) entry.cooledBinCount += 1;
      if (b.latitude !== 0 || b.longitude !== 0) {
        entry.latSum += b.latitude;
        entry.lngSum += b.longitude;
        entry.coordCount += 1;
      }
    });

    filteredItems.forEach((item) => {
      const bin = binById.get(item.binId);
      const entry = ensureEntry(
        bin?.neighborhood || item.binName || "حي غير محدد",
        bin?.city || ""
      );
      entry.totalPublished += 1;
      if (item.status === "claimed") entry.totalClaimed += 1;
      if (item.status === "available") entry.availableNow += 1;
      if (item.status === "expired") entry.expiredCount += 1;
    });

    return Array.from(map.entries())
      .map(([key, e]) => {
        const claimRate =
          e.totalPublished > 0
            ? Math.round((e.totalClaimed / e.totalPublished) * 100)
            : 0;
        // High demand = high claim rate + high claimed volume + low remaining stock
        const scarcityBoost = e.availableNow === 0 && e.totalClaimed > 0 ? 25 : 0;
        const demandScore = Math.round(
          claimRate * 0.6 + Math.min(e.totalClaimed * 5, 40) + scarcityBoost
        );
        return {
          key,
          neighborhood: e.neighborhood,
          city: e.city,
          latitude: e.coordCount > 0 ? e.latSum / e.coordCount : 0,
          longitude: e.coordCount > 0 ? e.lngSum / e.coordCount : 0,
          binCount: e.binCount,
          cooledBinCount: e.cooledBinCount,
          totalPublished: e.totalPublished,
          totalClaimed: e.totalClaimed,
          availableNow: e.availableNow,
          expiredCount: e.expiredCount,
          claimRate,
          demandScore,
        };
      })
      .sort((a, b) =>
        heatMode === "demand"
          ? b.demandScore - a.demandScore
          : b.totalPublished - a.totalPublished
      );
  }, [bins, filteredItems, heatMode]);

  const categoryMetrics = useMemo(() => {
    const map = new Map<
      string,
      { name: string; published: number; claimed: number; expired: number }
    >();
    filteredItems.forEach((item) => {
      const name = item.categoryNameAr || "غير مصنف";
      const cur = map.get(name) ?? { name, published: 0, claimed: 0, expired: 0 };
      cur.published += 1;
      if (item.status === "claimed") cur.claimed += 1;
      if (item.status === "expired") cur.expired += 1;
      map.set(name, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.published - a.published);
  }, [filteredItems]);

  const topExpansionTarget = useMemo(() => {
    return [...neighborhoodMetrics]
      .filter((m) => m.totalClaimed > 0)
      .sort((a, b) => b.demandScore - a.demandScore)[0];
  }, [neighborhoodMetrics]);

  function handleExportCsv() {
    const periodLabel = formatMonthLabelAr(selectedMonth);
    const lines: string[] = [
      [csvCell("تقرير الأثر المجتمعي — منصة إطعام"), csvCell(periodLabel)].join(","),
      "",
      [csvCell("المؤشر"), csvCell("القيمة")].join(","),
      [csvCell("إجمالي الوجبات المنشورة"), summary.totalPublished].join(","),
      [csvCell("الوجبات المُنقذة (تم استلامها)"), summary.totalClaimed].join(","),
      [csvCell("نسبة الإنقاذ %"), `${summary.rescueRate}%`].join(","),
      [csvCell("الوزن التقديري للطعام المُنقذ (كجم)"), summary.estimatedKgSaved].join(","),
      [csvCell("الشركاء الموثّقون النشطون"), summary.verifiedPartners].join(","),
      "",
      [
        csvCell("الحي"),
        csvCell("المدينة"),
        csvCell("عدد الحاويات"),
        csvCell("المنشور"),
        csvCell("المُستلم"),
        csvCell("المتاح حالياً"),
        csvCell("نسبة الاستلام %"),
      ].join(","),
      ...neighborhoodMetrics.map((m) =>
        [
          csvCell(m.neighborhood),
          csvCell(m.city || "—"),
          m.binCount,
          m.totalPublished,
          m.totalClaimed,
          m.availableNow,
          `${m.claimRate}%`,
        ].join(",")
      ),
      "",
      [
        csvCell("التصنيف"),
        csvCell("المنشور"),
        csvCell("المُستلم"),
        csvCell("منتهي الصلاحية"),
      ].join(","),
      ...categoryMetrics.map((c) =>
        [csvCell(c.name), c.published, c.claimed, c.expired].join(",")
      ),
    ];

    // UTF-8 BOM ensures Excel opens Arabic text without mojibake
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `etaam-impact-report-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportExcel() {
    const periodLabel = formatMonthLabelAr(selectedMonth);
    const rowXml = (cells: Array<string | number>) =>
      `<Row>${cells
        .map((c) =>
          typeof c === "number"
            ? `<Cell><Data ss:Type="Number">${c}</Data></Cell>`
            : `<Cell><Data ss:Type="String">${escapeXml(c)}</Data></Cell>`
        )
        .join("")}</Row>`;

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="ملخص الأثر">
    <Table>
      ${rowXml(["تقرير الأثر — منصة إطعام", periodLabel])}
      ${rowXml(["إجمالي الوجبات المنشورة", summary.totalPublished])}
      ${rowXml(["الوجبات المُنقذة (تم استلامها)", summary.totalClaimed])}
      ${rowXml(["نسبة الإنقاذ (%)", summary.rescueRate])}
      ${rowXml(["الوزن التقديري المُنقذ (كجم)", summary.estimatedKgSaved])}
      ${rowXml(["الشركاء الموثّقون", summary.verifiedPartners])}
    </Table>
  </Worksheet>
  <Worksheet ss:Name="توزيع الأحياء">
    <Table>
      ${rowXml(["الحي", "المدينة", "الحاويات", "المنشور", "المُستلم", "المتاح حالياً", "نسبة الاستلام %"])}
      ${neighborhoodMetrics
        .map((m) =>
          rowXml([
            m.neighborhood,
            m.city || "—",
            m.binCount,
            m.totalPublished,
            m.totalClaimed,
            m.availableNow,
            m.claimRate,
          ])
        )
        .join("")}
    </Table>
  </Worksheet>
  <Worksheet ss:Name="التصنيفات">
    <Table>
      ${rowXml(["التصنيف", "المنشور", "المُستلم", "منتهي الصلاحية"])}
      ${categoryMetrics
        .map((c) => rowXml([c.name, c.published, c.claimed, c.expired]))
        .join("")}
    </Table>
  </Worksheet>
</Workbook>`;

    const blob = new Blob([xml], {
      type: "application/vnd.ms-excel;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `etaam-impact-report-${selectedMonth}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportPdf() {
    const win = window.open("", "_blank", "width=920,height=1000");
    if (!win) return;

    const periodLabel = escapeHtml(formatMonthLabelAr(selectedMonth));
    const generatedAt = escapeHtml(
      new Intl.DateTimeFormat("ar-SA", { dateStyle: "long" }).format(new Date())
    );

    const neighborhoodRows = neighborhoodMetrics
      .map(
        (m) => `<tr>
          <td>${escapeHtml(m.neighborhood)}</td>
          <td>${escapeHtml(m.city || "—")}</td>
          <td>${m.binCount}</td>
          <td>${m.totalPublished}</td>
          <td>${m.totalClaimed}</td>
          <td>${m.claimRate}%</td>
        </tr>`
      )
      .join("");

    const categoryRows = categoryMetrics
      .map(
        (c) => `<tr>
          <td>${escapeHtml(c.name)}</td>
          <td>${c.published}</td>
          <td>${c.claimed}</td>
          <td>${c.expired}</td>
        </tr>`
      )
      .join("");

    win.document.write(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>تقرير الأثر المجتمعي — منصة إطعام</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: "Segoe UI", Tahoma, Arial, sans-serif; color: #0f172a; margin: 0; padding: 16px; }
    .hero { background: linear-gradient(135deg, #0f172a, #1e1b4b 60%, #ea580c); color: #fff; padding: 24px; border-radius: 16px; margin-bottom: 20px; }
    .hero h1 { margin: 0 0 6px; font-size: 24px; }
    .hero p { margin: 0; font-size: 13px; opacity: 0.9; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 22px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; background: #f8fafc; }
    .kpi .label { font-size: 11px; color: #64748b; }
    .kpi .val { font-size: 24px; font-weight: 900; margin-top: 4px; color: #0f172a; }
    h2 { font-size: 16px; margin: 20px 0 10px; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: right; }
    th { background: #f1f5f9; font-weight: 700; }
    .footer { margin-top: 24px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="hero">
    <h1>تقرير الأثر المجتمعي — منصة إطعام (Et'aam)</h1>
    <p>الفترة: ${periodLabel} • تاريخ الإصدار: ${generatedAt}</p>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="label">الوجبات المُنقذة</div><div class="val">${summary.totalClaimed}</div></div>
    <div class="kpi"><div class="label">إجمالي المنشور</div><div class="val">${summary.totalPublished}</div></div>
    <div class="kpi"><div class="label">نسبة الإنقاذ</div><div class="val">${summary.rescueRate}%</div></div>
    <div class="kpi"><div class="label">وزن الطعام المُنقذ</div><div class="val">${summary.estimatedKgSaved} كجم</div></div>
  </div>
  <h2>التوزيع حسب الأحياء</h2>
  <table>
    <thead><tr><th>الحي</th><th>المدينة</th><th>الحاويات</th><th>المنشور</th><th>المُستلم</th><th>نسبة الاستلام</th></tr></thead>
    <tbody>${neighborhoodRows || '<tr><td colspan="6">لا توجد بيانات في هذه الفترة</td></tr>'}</tbody>
  </table>
  <h2>التوزيع حسب تصنيفات الطعام</h2>
  <table>
    <thead><tr><th>التصنيف</th><th>المنشور</th><th>المُستلم</th><th>منتهي الصلاحية</th></tr></thead>
    <tbody>${categoryRows || '<tr><td colspan="4">لا توجد بيانات في هذه الفترة</td></tr>'}</tbody>
  </table>
  <div class="footer">
    <span>صادر من لوحة إدارة منصة إطعام</span>
    <span>الشركاء الموثّقون النشطون: ${summary.verifiedPartners}</span>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  }

  return (
    <div className="space-y-6">
      {/* Period Selector & Export Actions */}
      <div className="etaam-card p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-bold text-etaam-ink">فترة التقرير:</label>
          <div className="w-56">
            <SearchableSelect
              value={selectedMonth}
              onChange={setSelectedMonth}
              options={[
                { value: "all", label: "جميع الأشهر (إجمالي)" },
                ...availableMonths.map((ym) => ({
                  value: ym,
                  label: formatMonthLabelAr(ym),
                })),
              ]}
              ariaLabel="فترة التقرير"
            />
          </div>
          <div className="relative w-full sm:w-56">
            <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={neighborhoodSearch}
              onChange={(e) => setNeighborhoodSearch(e.target.value)}
              placeholder="فلترة حسب الحي أو المدينة..."
              className="etaam-input pr-9 py-2 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="etaam-btn-secondary text-xs"
          >
            <FileText className="h-4 w-4" />
            <span>تصدير CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="etaam-btn-secondary text-xs"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>تصدير Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="etaam-btn-primary text-xs"
          >
            <Printer className="h-4 w-4" />
            <span>تصدير تقرير PDF</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="etaam-card p-5">
          <p className="text-xs font-bold text-etaam-ink-muted">
            الوجبات المُنقذة (تم استلامها)
          </p>
          <p className="font-display text-3xl font-black text-etaam-primary mt-1.5 tabular-nums">
            {summary.totalClaimed}
          </p>
          <p className="text-xs text-etaam-ink-muted mt-1">
            من أصل {summary.totalPublished} وجبة منشورة
          </p>
        </div>
        <div className="etaam-card p-5">
          <p className="text-xs font-bold text-etaam-ink-muted">نسبة الإنقاذ</p>
          <p className="font-display text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1.5 tabular-nums">
            {summary.rescueRate}%
          </p>
          <p className="text-xs text-etaam-ink-muted mt-1">
            منتهي الصلاحية: {summary.totalExpired}
          </p>
        </div>
        <div className="etaam-card p-5">
          <p className="text-xs font-bold text-etaam-ink-muted">
            الوزن التقديري المُنقذ
          </p>
          <p className="font-display text-3xl font-black text-etaam-indigo mt-1.5 tabular-nums">
            {summary.estimatedKgSaved} كجم
          </p>
          <p className="text-xs text-etaam-ink-muted mt-1">
            بمعدل ~0.5 كجم لكل وجبة
          </p>
        </div>
        <div className="etaam-card p-5">
          <p className="text-xs font-bold text-etaam-ink-muted">
            الشركاء الموثّقون
          </p>
          <p className="font-display text-3xl font-black text-etaam-amber mt-1.5 tabular-nums">
            {summary.verifiedPartners}
          </p>
          <p className="text-xs text-etaam-ink-muted mt-1">
            أحياء مغطاة: {neighborhoodMetrics.length}
          </p>
        </div>
      </div>

      {/* Interactive Neighborhood Heatmap */}
      <div className="etaam-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-bold text-lg text-etaam-ink flex items-center gap-2">
              <Flame className="h-5 w-5 text-etaam-primary" />
              <span>الخريطة الحرارية للأحياء (الاحتياج وكثافة التبرع)</span>
            </h2>
            <p className="text-xs text-etaam-ink-muted mt-0.5">
              تساعدك على معرفة الأحياء التي تفرغ فيها الحاويات بسرعة لاختيار موقع
              الحاوية القادمة بناءً على بيانات حقيقية
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-etaam-canvas border border-etaam-border p-1">
            <button
              type="button"
              onClick={() => setHeatMode("demand")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                heatMode === "demand"
                  ? "bg-etaam-primary text-white"
                  : "text-etaam-ink-muted hover:text-etaam-ink"
              }`}
            >
              شدة الاحتياج (تفرغ سريعاً)
            </button>
            <button
              type="button"
              onClick={() => setHeatMode("donations")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                heatMode === "donations"
                  ? "bg-emerald-600 text-white"
                  : "text-etaam-ink-muted hover:text-etaam-ink"
              }`}
            >
              كثافة التبرع والفائض
            </button>
          </div>
        </div>

        {topExpansionTarget ? (
          <div className="rounded-xl bg-etaam-light border border-etaam-primary/25 px-4 py-3 text-xs text-etaam-dark flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-etaam-primary shrink-0" />
            <span>
              <strong>توصية التوسع الذكية:</strong> حي{" "}
              <strong>{topExpansionTarget.neighborhood}</strong>
              {topExpansionTarget.city ? ` (${topExpansionTarget.city})` : ""}{" "}
              يسجل أعلى مؤشر احتياج بنسبة استلام{" "}
              <strong>{topExpansionTarget.claimRate}%</strong> — يُنصح بإعطاء هذا
              الحي الأولوية عند إضافة حاوية مبردة جديدة.
            </span>
          </div>
        ) : null}

        <NeighborhoodHeatmap metrics={neighborhoodMetrics} mode={heatMode} />
      </div>

      {/* Breakdown Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 etaam-card p-6">
          <h3 className="font-bold text-base text-etaam-ink flex items-center gap-2 mb-4">
            <MapPin className="h-4 w-4 text-etaam-primary" />
            <span>ترتيب الأحياء حسب النشاط والاحتياج</span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-etaam-border text-etaam-ink-muted">
                <tr>
                  <th className="py-2.5 px-3 font-bold">الحي</th>
                  <th className="py-2.5 px-3 font-bold">الحاويات</th>
                  <th className="py-2.5 px-3 font-bold">المنشور</th>
                  <th className="py-2.5 px-3 font-bold">المُستلم</th>
                  <th className="py-2.5 px-3 font-bold">نسبة الاستلام</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-etaam-border/60">
                {neighborhoodMetrics
                  .filter((m) => {
                    const q = neighborhoodSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      m.neighborhood.toLowerCase().includes(q) ||
                      m.city.toLowerCase().includes(q)
                    );
                  })
                  .map((m) => (
                  <tr key={m.key}>
                    <td className="py-2.5 px-3 font-bold text-etaam-ink">
                      {m.neighborhood}
                      {m.city ? (
                        <span className="text-etaam-ink-muted font-normal">
                          {" "}
                          — {m.city}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{m.binCount}</td>
                    <td className="py-2.5 px-3 tabular-nums">
                      {m.totalPublished}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums font-bold text-etaam-primary">
                      {m.totalClaimed}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">
                      <span className="px-2 py-0.5 rounded-full bg-etaam-soft font-bold">
                        {m.claimRate}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 etaam-card p-6">
          <h3 className="font-bold text-base text-etaam-ink flex items-center gap-2 mb-4">
            <TrendingUp className="h-4 w-4 text-etaam-indigo" />
            <span>توزيع الوجبات حسب التصنيف</span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-etaam-border text-etaam-ink-muted">
                <tr>
                  <th className="py-2.5 px-3 font-bold">التصنيف</th>
                  <th className="py-2.5 px-3 font-bold">المنشور</th>
                  <th className="py-2.5 px-3 font-bold">المُستلم</th>
                  <th className="py-2.5 px-3 font-bold">منتهي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-etaam-border/60">
                {categoryMetrics.map((c) => (
                  <tr key={c.name}>
                    <td className="py-2.5 px-3 font-bold text-etaam-ink">
                      {c.name}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{c.published}</td>
                    <td className="py-2.5 px-3 tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                      {c.claimed}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-etaam-ink-muted">
                      {c.expired}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
