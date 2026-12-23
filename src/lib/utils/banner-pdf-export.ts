import type { BannerRecord } from "@/types";

const THEME_LABELS: Record<BannerRecord["colorTheme"], string> = {
  emerald: "النمط الأساسي",
  cyan: "أزرق التبريد",
  amber: "العنبر الدافئ",
};

// Official Et'aam 3.0 Brand Tokens ("Sunset Coral & Midnight Indigo" — Warm Porcelain)
const BRAND = {
  indigo: "#1E1B4B",
  indigoDeep: "#161533",
  indigoAccent: "#4F46E5",
  coral: "#F97316",
  coralDark: "#EA580C",
  coralSoft: "#FFF1EB",
  amber: "#D97706",
  amberSoft: "#FFFBEB",
  cooling: "#0284C7",
  coolingSoft: "#ECFAFF",
  paper: "#FFFFFF",
  canvas: "#F8F7F5",
  soft: "#F1EFEA",
  rowAlt: "#FAF9F7",
  border: "#E7E3DC",
  borderStrong: "#D6D0C6",
  ink: "#111322",
  inkMuted: "#646880",
};

// Keeps banner color preview faithful to the actual mobile banner widget gradients
const BANNER_PREVIEW_HEX: Record<BannerRecord["colorTheme"], [string, string]> = {
  emerald: ["#156343", "#0E462F"],
  cyan: ["#0E7490", "#164E63"],
  amber: ["#B86B1A", "#7C2D12"],
};

function escapeHtml(raw: string | number | null | undefined): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHref(raw: string | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : "";
}

function buildReferenceCode(prefix: string): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${y}${m}${d}-${rand}`;
}

function formatArabicDateTime(): string {
  try {
    return new Intl.DateTimeFormat("ar-YE", {
      dateStyle: "long",
      timeStyle: "short",
    }).format(new Date());
  } catch {
    return new Date().toLocaleString("ar");
  }
}

function formatShortDate(): string {
  try {
    return new Intl.DateTimeFormat("ar-YE", {
      dateStyle: "medium",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function hasAdDetails(b: BannerRecord): boolean {
  return Boolean(
    b.advertiserName?.trim() ||
      b.details?.trim() ||
      b.locationText?.trim() ||
      b.whatsapp?.trim() ||
      b.phone?.trim() ||
      b.actionUrl?.trim() ||
      (b.latitude !== null && b.latitude !== undefined)
  );
}

function getLogoUrl(): string {
  if (typeof window === "undefined") return "/etaam-logo.svg";
  return `${window.location.origin}/etaam-logo.svg`;
}

function baseDocumentStyles(
  orientation: "landscape" | "portrait",
  refCode: string
): string {
  const shortDate = escapeHtml(formatShortDate());
  return `
    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800&display=swap');

    @page {
      size: A4 ${orientation};
      margin: 12mm 12mm 16mm 12mm;
      @bottom-right {
        content: "منصة إطعام (Et'aam)  |  ${shortDate}";
        font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
        font-size: 8pt;
        color: ${BRAND.inkMuted};
        border-top: 0.75pt solid ${BRAND.border};
        padding-top: 4pt;
      }
      @bottom-center {
        content: "المرجع: ${escapeHtml(refCode)}";
        font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
        font-size: 8pt;
        color: ${BRAND.inkMuted};
        border-top: 0.75pt solid ${BRAND.border};
        padding-top: 4pt;
      }
      @bottom-left {
        content: "صفحة " counter(page) " من " counter(pages);
        font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
        font-size: 8pt;
        font-weight: 700;
        color: ${BRAND.indigo};
        border-top: 0.75pt solid ${BRAND.border};
        padding-top: 4pt;
      }
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    html, body {
      margin: 0;
      padding: 0;
      direction: rtl;
      font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
      background: ${BRAND.canvas};
      color: ${BRAND.ink};
      font-size: 11px;
      line-height: 1.5;
    }

    /* Preview bar (never printed) */
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 50;
      background: ${BRAND.indigo};
      color: #ffffff;
      padding: 10px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      border-bottom: 3px solid ${BRAND.coral};
    }
    .toolbar-title {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: -0.1px;
    }
    .toolbar-sub {
      font-size: 11px;
      color: #cbd5e1;
      font-weight: 500;
      margin-inline-start: 10px;
    }
    .toolbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .btn {
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      padding: 7px 16px;
      border-radius: 6px;
      border: 1px solid transparent;
      cursor: pointer;
    }
    .btn-primary {
      background: ${BRAND.coral};
      color: #ffffff;
    }
    .btn-primary:hover { background: ${BRAND.coralDark}; }
    .btn-outline {
      background: transparent;
      color: #ffffff;
      border-color: rgba(255, 255, 255, 0.35);
    }

    /* Paper container */
    .sheet {
      background: ${BRAND.paper};
      margin: 22px auto;
      padding: 28px 32px 26px;
      max-width: ${orientation === "landscape" ? "1120px" : "800px"};
      border: 1px solid ${BRAND.border};
      box-shadow: 0 2px 12px rgba(30, 27, 75, 0.06);
    }

    /* Official white letterhead */
    .letterhead {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 24px;
      padding-bottom: 16px;
    }
    .lh-brand {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .lh-logo {
      width: 54px;
      height: 54px;
      object-fit: contain;
      flex-shrink: 0;
    }
    .lh-org {
      font-size: 19px;
      font-weight: 800;
      color: ${BRAND.indigo};
      margin: 0;
      line-height: 1.2;
    }
    .lh-org span {
      font-weight: 600;
      font-size: 13px;
      color: ${BRAND.coralDark};
      margin-inline-start: 6px;
    }
    .lh-tagline {
      font-size: 11px;
      color: ${BRAND.inkMuted};
      margin: 2px 0 0;
    }

    .lh-meta {
      border-collapse: collapse;
      font-size: 10.5px;
      min-width: 220px;
    }
    .lh-meta td {
      padding: 2px 0;
      vertical-align: top;
    }
    .lh-meta td.k {
      color: ${BRAND.inkMuted};
      padding-inline-end: 12px;
      font-weight: 600;
      white-space: nowrap;
    }
    .lh-meta td.v {
      color: ${BRAND.ink};
      font-weight: 700;
      text-align: left;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    /* Signature two-tone rule (Midnight Indigo + Sunset Coral accent) */
    .brand-rule {
      display: flex;
      height: 3px;
      width: 100%;
      margin-bottom: 18px;
      background: ${BRAND.indigo};
    }
    .brand-rule .accent {
      width: 110px;
      background: ${BRAND.coral};
    }

    /* Document title block */
    .doc-heading {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 14px;
    }
    .doc-title {
      font-size: 17px;
      font-weight: 800;
      color: ${BRAND.indigo};
      margin: 0;
    }
    .doc-scope {
      font-size: 10.5px;
      color: ${BRAND.inkMuted};
      font-weight: 500;
    }

    /* Document footer / signature line */
    .doc-footer {
      margin-top: 24px;
      padding-top: 12px;
      border-top: 1px solid ${BRAND.border};
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 24px;
      page-break-inside: avoid;
      position: relative;
    }
    .doc-footer::before {
      content: "";
      position: absolute;
      top: -1px;
      right: 0;
      width: 84px;
      height: 2px;
      background: ${BRAND.coral};
    }
    .ft-info {
      font-size: 9.8px;
      color: ${BRAND.inkMuted};
      line-height: 1.65;
    }
    .ft-info strong {
      color: ${BRAND.indigo};
      font-weight: 700;
    }
    .ft-sign {
      text-align: center;
      min-width: 170px;
      font-size: 10px;
      color: ${BRAND.inkMuted};
    }
    .ft-sign-line {
      border-bottom: 1px solid ${BRAND.indigo};
      height: 22px;
      margin-bottom: 5px;
    }
    .ft-sign strong {
      color: ${BRAND.indigo};
      font-weight: 700;
      display: block;
      font-size: 10.5px;
    }

    @media print {
      html, body {
        background: #ffffff !important;
      }
      .toolbar {
        display: none !important;
      }
      .sheet {
        margin: 0 !important;
        padding: 0 !important;
        max-width: 100% !important;
        border: none !important;
        box-shadow: none !important;
      }
    }
  `;
}

export function openBannersReportPdf(
  banners: BannerRecord[],
  filterSummary?: string
): boolean {
  const win = window.open("", "_blank", "width=1200,height=860");
  if (!win) return false;

  const refCode = buildReferenceCode("ETM-BNR");
  const dateStr = escapeHtml(formatArabicDateTime());
  const logoUrl = escapeHtml(getLogoUrl());

  const total = banners.length;
  const activeCount = banners.filter((b) => b.isActive).length;
  const inactiveCount = total - activeCount;
  const commercialCount = banners.filter((b) => b.isAd).length;
  const clickableCount = banners.filter(hasAdDetails).length;
  const imageCount = banners.filter((b) => Boolean(b.imageUrl)).length;

  const rowsHtml = banners
    .map((b, idx) => {
      const [c1, c2] = BANNER_PREVIEW_HEX[b.colorTheme];
      const preview = b.imageUrl
        ? `<img src="${escapeHtml(b.imageUrl)}" alt="" class="thumb" />`
        : `<div class="thumb-txt" style="background:linear-gradient(135deg,${c1},${c2});">${escapeHtml(
            b.badge || "بنر نصي"
          )}</div>`;

      const displayTitle =
        b.title.trim() || b.advertiserName?.trim() || "بنر صورة";
      const subText =
        b.body.trim() || b.details?.trim().slice(0, 95) || "";
      const safeLink = safeHref(b.actionUrl);

      const typeLabel = b.imageUrl
        ? "صورة"
        : `نصي — ${THEME_LABELS[b.colorTheme]}`;

      const locLines: string[] = [];
      if (b.locationText?.trim()) locLines.push(escapeHtml(b.locationText.trim()));
      if (
        b.latitude !== null &&
        b.latitude !== undefined &&
        b.longitude !== null &&
        b.longitude !== undefined
      ) {
        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${b.latitude},${b.longitude}`;
        locLines.push(
          `<a class="doc-link" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener">${b.latitude.toFixed(
            4
          )}, ${b.longitude.toFixed(4)}</a>`
        );
      }

      const contactLines: string[] = [];
      if (b.whatsapp?.trim()) {
        contactLines.push(
          `<div><span class="lbl">واتساب:</span> <span class="ltr">${escapeHtml(
            b.whatsapp.trim()
          )}</span></div>`
        );
      }
      if (b.phone?.trim()) {
        contactLines.push(
          `<div><span class="lbl">هاتف:</span> <span class="ltr">${escapeHtml(
            b.phone.trim()
          )}</span></div>`
        );
      }
      if (safeLink) {
        contactLines.push(
          `<div><a class="doc-link" href="${escapeHtml(
            safeLink
          )}" target="_blank" rel="noopener">${escapeHtml(
            b.actionLabel?.trim() || "رابط خارجي"
          )}</a></div>`
        );
      }

      return `
        <tr>
          <td class="c-idx">${idx + 1}</td>
          <td class="c-prev">${preview}</td>
          <td class="c-title">
            <div class="t-main">${escapeHtml(displayTitle)}${
        b.isAd ? `<span class="tag-ad">إعلان</span>` : ""
      }</div>
            ${subText ? `<div class="t-sub">${escapeHtml(subText)}</div>` : ""}
            <div class="t-meta">${escapeHtml(typeLabel)}${
        b.badge?.trim() ? ` &nbsp;·&nbsp; شارة: ${escapeHtml(b.badge.trim())}` : ""
      }</div>
          </td>
          <td class="c-adv">${
            b.advertiserName?.trim()
              ? `<strong>${escapeHtml(b.advertiserName.trim())}</strong>`
              : `<span class="dash">—</span>`
          }</td>
          <td class="c-loc">${
            locLines.length ? locLines.join("<br/>") : `<span class="dash">—</span>`
          }</td>
          <td class="c-contact">${
            contactLines.length ? contactLines.join("") : `<span class="dash">—</span>`
          }</td>
          <td class="c-order">${escapeHtml(b.sortOrder)}</td>
          <td class="c-status">
            <span class="st ${b.isActive ? "st-on" : "st-off"}">
              <span class="dot"></span>${b.isActive ? "مفعّل" : "مخفي"}
            </span>
          </td>
        </tr>
      `;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>كشف البنرات والإعلانات — إطعام (${escapeHtml(refCode)})</title>
  <style>
    ${baseDocumentStyles("landscape", refCode)}

    /* Clean editorial summary bar (no heavy boxes) */
    .summary-strip {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      border: 1px solid ${BRAND.border};
      background: ${BRAND.canvas};
      margin-bottom: 16px;
      page-break-inside: avoid;
    }
    .sum-item {
      padding: 10px 12px;
      text-align: center;
      border-inline-start: 1px solid ${BRAND.border};
    }
    .sum-item:first-child {
      border-inline-start: none;
    }
    .sum-val {
      font-size: 18px;
      font-weight: 800;
      color: ${BRAND.indigo};
      line-height: 1.2;
      font-variant-numeric: tabular-nums;
    }
    .sum-item.is-coral .sum-val {
      color: ${BRAND.coralDark};
    }
    .sum-item.is-muted .sum-val {
      color: ${BRAND.inkMuted};
    }
    .sum-lbl {
      font-size: 9.8px;
      font-weight: 600;
      color: ${BRAND.inkMuted};
      margin-top: 2px;
    }

    /* Data table */
    table.data {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid ${BRAND.borderStrong};
      font-size: 10.2px;
    }
    table.data thead {
      display: table-header-group;
    }
    table.data thead th {
      background: ${BRAND.indigo};
      color: #ffffff;
      font-weight: 700;
      font-size: 10.2px;
      padding: 9px 8px;
      text-align: right;
      border-bottom: 2.5px solid ${BRAND.coral};
      white-space: nowrap;
    }
    table.data tbody tr {
      page-break-inside: avoid;
    }
    table.data tbody tr:nth-child(even) td {
      background: ${BRAND.rowAlt};
    }
    table.data tbody td {
      padding: 8px 8px;
      border-bottom: 1px solid ${BRAND.border};
      vertical-align: top;
    }
    table.data tbody tr:last-child td {
      border-bottom: none;
    }

    .c-idx { width: 28px; text-align: center; color: ${BRAND.inkMuted}; font-weight: 700; font-variant-numeric: tabular-nums; }
    .c-prev { width: 92px; }
    .c-adv { width: 118px; color: ${BRAND.indigo}; font-size: 10.3px; }
    .c-loc { width: 145px; color: ${BRAND.ink}; font-size: 9.6px; line-height: 1.45; }
    .c-contact { width: 148px; font-size: 9.5px; line-height: 1.55; }
    .c-order { width: 48px; text-align: center; font-weight: 700; color: ${BRAND.indigo}; font-variant-numeric: tabular-nums; }
    .c-status { width: 64px; text-align: center; white-space: nowrap; }

    .thumb {
      width: 82px;
      height: 36px;
      object-fit: cover;
      display: block;
      border: 1px solid ${BRAND.borderStrong};
      border-radius: 3px;
    }
    .thumb-txt {
      width: 82px;
      height: 36px;
      border-radius: 3px;
      color: #ffffff;
      font-size: 9px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 2px 4px;
    }

    .t-main {
      font-weight: 800;
      font-size: 10.8px;
      color: ${BRAND.ink};
      line-height: 1.35;
    }
    .t-sub {
      font-size: 9.5px;
      color: ${BRAND.inkMuted};
      margin-top: 2px;
      line-height: 1.4;
      max-width: 260px;
    }
    .t-meta {
      font-size: 8.8px;
      color: ${BRAND.inkMuted};
      margin-top: 3px;
    }
    .tag-ad {
      display: inline-block;
      margin-inline-start: 6px;
      padding: 0 6px;
      font-size: 8.8px;
      font-weight: 700;
      color: ${BRAND.coralDark};
      background: ${BRAND.coralSoft};
      border: 1px solid ${BRAND.coral};
      border-radius: 2px;
      vertical-align: middle;
    }
    .lbl {
      color: ${BRAND.inkMuted};
      font-weight: 600;
    }
    .ltr {
      direction: ltr;
      unicode-bidi: embed;
      font-weight: 600;
      color: ${BRAND.ink};
    }
    .doc-link {
      color: ${BRAND.indigoAccent};
      text-decoration: none;
      font-weight: 600;
      border-bottom: 1px solid ${BRAND.borderStrong};
    }
    .dash { color: #b0b5c3; }

    .st {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 9.6px;
      font-weight: 700;
    }
    .st .dot {
      width: 6px;
      height: 6px;
      border-radius: 999px;
      display: inline-block;
    }
    .st-on { color: ${BRAND.indigo}; }
    .st-on .dot { background: ${BRAND.coral}; }
    .st-off { color: ${BRAND.inkMuted}; }
    .st-off .dot { background: #cbd5e1; }

    .empty-row {
      text-align: center;
      padding: 32px 16px;
      border: 1px solid ${BRAND.border};
      color: ${BRAND.inkMuted};
      font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <span class="toolbar-title">معاينة التقرير الرسمي — البنرات والإعلانات</span>
      <span class="toolbar-sub">${total} سجل</span>
    </div>
    <div class="toolbar-actions">
      <button class="btn btn-primary" onclick="window.print()">طباعة / حفظ كـ PDF</button>
      <button class="btn btn-outline" onclick="window.close()">إغلاق</button>
    </div>
  </div>

  <div class="sheet">
    <header class="letterhead">
      <div class="lh-brand">
        <img src="${logoUrl}" alt="شعار إطعام" class="lh-logo" onerror="this.style.display='none'" />
        <div>
          <h1 class="lh-org">منصة إطعام <span>Et'aam</span></h1>
          <p class="lh-tagline">منصة حفظ النعمة والتكافل المجتمعي الذكي — إدارة المحتوى والإعلانات</p>
        </div>
      </div>
      <table class="lh-meta">
        <tr><td class="k">نوع الوثيقة</td><td class="v">كشف رسمي</td></tr>
        <tr><td class="k">رقم المرجع</td><td class="v">${escapeHtml(refCode)}</td></tr>
        <tr><td class="k">تاريخ الإصدار</td><td class="v">${dateStr}</td></tr>
      </table>
    </header>

    <div class="brand-rule"><span class="accent"></span></div>

    <div class="doc-heading">
      <h2 class="doc-title">كشف البنرات والإعلانات في التطبيق</h2>
      <div class="doc-scope">${escapeHtml(filterSummary || "جميع السجلات")}</div>
    </div>

    <section class="summary-strip">
      <div class="sum-item">
        <div class="sum-val">${total}</div>
        <div class="sum-lbl">إجمالي البنرات</div>
      </div>
      <div class="sum-item is-coral">
        <div class="sum-val">${activeCount}</div>
        <div class="sum-lbl">مفعّل حالياً</div>
      </div>
      <div class="sum-item is-muted">
        <div class="sum-val">${inactiveCount}</div>
        <div class="sum-lbl">مخفي / متوقف</div>
      </div>
      <div class="sum-item is-coral">
        <div class="sum-val">${commercialCount}</div>
        <div class="sum-lbl">إعلانات تجارية</div>
      </div>
      <div class="sum-item">
        <div class="sum-val">${clickableCount}</div>
        <div class="sum-lbl">تفاصيل معلن</div>
      </div>
      <div class="sum-item">
        <div class="sum-val">${imageCount}</div>
        <div class="sum-lbl">بنرات صور</div>
      </div>
    </section>

    ${
      banners.length === 0
        ? `<div class="empty-row">لا توجد بنرات مطابقة لعرضها في هذا الكشف.</div>`
        : `
      <table class="data">
        <thead>
          <tr>
            <th>م</th>
            <th>المعاينة</th>
            <th>العنوان والتفاصيل</th>
            <th>المعلن</th>
            <th>الموقع</th>
            <th>التواصل والروابط</th>
            <th>الترتيب</th>
            <th>الحالة</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    `
    }

    <footer class="doc-footer">
      <div class="ft-info">
        <strong>منصة إطعام (Et'aam)</strong> — صُدرت هذه الوثيقة من لوحة الإدارة الرسمية.<br/>
        البيانات تعكس حالة البنرات لحظة الإصدار (${dateStr}) · الروابط والإحداثيات قابلة للنقر داخل ملف PDF.
      </div>
      <div class="ft-sign">
        <div class="ft-sign-line"></div>
        <strong>إدارة منصة إطعام</strong>
        <span>المرجع: ${escapeHtml(refCode)}</span>
      </div>
    </footer>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}

export function openSingleBannerPdf(banner: BannerRecord): boolean {
  const win = window.open("", "_blank", "width=880,height=920");
  if (!win) return false;

  const refCode = buildReferenceCode("ETM-AD");
  const dateStr = escapeHtml(formatArabicDateTime());
  const logoUrl = escapeHtml(getLogoUrl());
  const [c1, c2] = BANNER_PREVIEW_HEX[banner.colorTheme];
  const displayTitle =
    banner.title.trim() || banner.advertiserName?.trim() || "إعلان / بنر داخل التطبيق";
  const safeLink = safeHref(banner.actionUrl);
  const hasCoords =
    banner.latitude !== null &&
    banner.latitude !== undefined &&
    banner.longitude !== null &&
    banner.longitude !== undefined;
  const mapsUrl = hasCoords
    ? `https://www.google.com/maps/search/?api=1&query=${banner.latitude},${banner.longitude}`
    : banner.locationText?.trim()
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          banner.locationText.trim()
        )}`
      : "";

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>وثيقة إعلان — ${escapeHtml(displayTitle)} (${escapeHtml(refCode)})</title>
  <style>
    ${baseDocumentStyles("portrait", refCode)}

    .meta-strip {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      border: 1px solid ${BRAND.border};
      background: ${BRAND.canvas};
      margin-bottom: 16px;
      page-break-inside: avoid;
    }
    .ms-item {
      padding: 8px 12px;
      border-inline-start: 1px solid ${BRAND.border};
    }
    .ms-item:first-child { border-inline-start: none; }
    .ms-k { font-size: 9.2px; color: ${BRAND.inkMuted}; font-weight: 600; }
    .ms-v { font-size: 11px; color: ${BRAND.indigo}; font-weight: 800; margin-top: 1px; }
    .ms-v.coral { color: ${BRAND.coralDark}; }

    .artwork-frame {
      border: 1px solid ${BRAND.borderStrong};
      padding: 6px;
      background: ${BRAND.canvas};
      margin-bottom: 18px;
      page-break-inside: avoid;
    }
    .artwork-img {
      width: 100%;
      max-height: 235px;
      object-fit: cover;
      display: block;
    }
    .artwork-text {
      background: linear-gradient(135deg, ${c1} 0%, ${c2} 100%);
      color: #ffffff;
      padding: 26px 24px;
    }
    .artwork-text h3 {
      margin: 0 0 6px;
      font-size: 20px;
      font-weight: 800;
    }
    .artwork-text p {
      margin: 0;
      font-size: 13px;
      opacity: 0.94;
      line-height: 1.65;
    }
    .artwork-badge {
      display: inline-block;
      margin-bottom: 8px;
      font-size: 10px;
      font-weight: 700;
      padding: 2px 8px;
      border: 1px solid rgba(255, 255, 255, 0.5);
    }
    .artwork-caption {
      font-size: 9.2px;
      color: ${BRAND.inkMuted};
      text-align: center;
      padding-top: 5px;
    }

    .sec-title {
      font-size: 12px;
      font-weight: 800;
      color: ${BRAND.indigo};
      margin: 16px 0 8px;
      padding-bottom: 5px;
      border-bottom: 1.5px solid ${BRAND.indigo};
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .sec-title::before {
      content: "";
      width: 8px;
      height: 8px;
      background: ${BRAND.coral};
      display: inline-block;
    }

    table.kv {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid ${BRAND.border};
      font-size: 11px;
      margin-bottom: 12px;
      page-break-inside: avoid;
    }
    table.kv th {
      width: 28%;
      background: ${BRAND.soft};
      color: ${BRAND.indigo};
      font-weight: 700;
      text-align: right;
      padding: 9px 12px;
      border-bottom: 1px solid ${BRAND.border};
      border-inline-start: 1px solid ${BRAND.border};
      vertical-align: top;
    }
    table.kv td {
      background: ${BRAND.paper};
      color: ${BRAND.ink};
      font-weight: 600;
      padding: 9px 12px;
      border-bottom: 1px solid ${BRAND.border};
      vertical-align: top;
      word-break: break-word;
    }
    table.kv tr:last-child th,
    table.kv tr:last-child td {
      border-bottom: none;
    }
    .detail-box {
      border: 1px solid ${BRAND.border};
      border-right: 3px solid ${BRAND.coral};
      background: ${BRAND.rowAlt};
      padding: 12px 16px;
      font-size: 11.5px;
      line-height: 1.85;
      white-space: pre-wrap;
      color: ${BRAND.ink};
      page-break-inside: avoid;
    }
    .ltr {
      direction: ltr;
      unicode-bidi: embed;
      display: inline-block;
    }
    .doc-link {
      color: ${BRAND.indigoAccent};
      text-decoration: none;
      border-bottom: 1px solid ${BRAND.borderStrong};
      font-weight: 700;
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <span class="toolbar-title">وثيقة تفاصيل الإعلان — ${escapeHtml(displayTitle)}</span>
    </div>
    <div class="toolbar-actions">
      <button class="btn btn-primary" onclick="window.print()">طباعة / حفظ كـ PDF</button>
      <button class="btn btn-outline" onclick="window.close()">إغلاق</button>
    </div>
  </div>

  <div class="sheet">
    <header class="letterhead">
      <div class="lh-brand">
        <img src="${logoUrl}" alt="شعار إطعام" class="lh-logo" onerror="this.style.display='none'" />
        <div>
          <h1 class="lh-org">منصة إطعام <span>Et'aam</span></h1>
          <p class="lh-tagline">منصة حفظ النعمة والتكافل المجتمعي الذكي — إدارة الإعلانات والشراكات</p>
        </div>
      </div>
      <table class="lh-meta">
        <tr><td class="k">نوع الوثيقة</td><td class="v">${banner.isAd ? "إعلان تجاري" : "بنر رسمي"}</td></tr>
        <tr><td class="k">رقم المرجع</td><td class="v">${escapeHtml(refCode)}</td></tr>
        <tr><td class="k">تاريخ الإصدار</td><td class="v">${dateStr}</td></tr>
      </table>
    </header>

    <div class="brand-rule"><span class="accent"></span></div>

    <div class="doc-heading">
      <h2 class="doc-title">${escapeHtml(displayTitle)}</h2>
      <div class="doc-scope">معرّف السجل: <span class="ltr">${escapeHtml(banner.id)}</span></div>
    </div>

    <div class="meta-strip">
      <div class="ms-item">
        <div class="ms-k">حالة النشر</div>
        <div class="ms-v ${banner.isActive ? "coral" : ""}">${banner.isActive ? "مفعّل في التطبيق" : "مخفي / متوقف"}</div>
      </div>
      <div class="ms-item">
        <div class="ms-k">التصنيف</div>
        <div class="ms-v">${banner.isAd ? "إعلان (شارة إعلان)" : "بنر / تنبيه"}</div>
      </div>
      <div class="ms-item">
        <div class="ms-k">نوع العرض</div>
        <div class="ms-v">${banner.imageUrl ? "صورة" : `نصي — ${escapeHtml(THEME_LABELS[banner.colorTheme])}`}</div>
      </div>
      <div class="ms-item">
        <div class="ms-k">ترتيب الظهور</div>
        <div class="ms-v">#${escapeHtml(banner.sortOrder)}</div>
      </div>
    </div>

    <div class="artwork-frame">
      ${
        banner.imageUrl
          ? `<img src="${escapeHtml(banner.imageUrl)}" alt="${escapeHtml(displayTitle)}" class="artwork-img" />`
          : `<div class="artwork-text">
              ${banner.badge?.trim() ? `<span class="artwork-badge">${escapeHtml(banner.badge.trim())}</span>` : ""}
              <h3>${escapeHtml(displayTitle)}</h3>
              ${banner.body?.trim() ? `<p>${escapeHtml(banner.body.trim())}</p>` : ""}
            </div>`
      }
      <div class="artwork-caption">معاينة البنر كما يظهر في الشاشة الرئيسية لتطبيق إطعام</div>
    </div>

    <h3 class="sec-title">بيانات المعلن والإعلان</h3>
    <table class="kv">
      <tr>
        <th>اسم المعلن / الجهة</th>
        <td>${escapeHtml(banner.advertiserName?.trim() || "—")}</td>
      </tr>
      <tr>
        <th>عنوان البنر</th>
        <td>${escapeHtml(displayTitle)}</td>
      </tr>
      ${
        banner.badge?.trim()
          ? `<tr><th>الشارة الظاهرة</th><td>${escapeHtml(banner.badge.trim())}</td></tr>`
          : ""
      }
      ${
        banner.body?.trim()
          ? `<tr><th>النص المختصر</th><td>${escapeHtml(banner.body.trim())}</td></tr>`
          : ""
      }
    </table>

    ${
      banner.details?.trim()
        ? `<h3 class="sec-title">تفاصيل الإعلان والعرض</h3>
           <div class="detail-box">${escapeHtml(banner.details.trim())}</div>`
        : ""
    }

    <h3 class="sec-title">الموقع وقنوات التواصل</h3>
    <table class="kv">
      <tr>
        <th>وصف الموقع</th>
        <td>${escapeHtml(banner.locationText?.trim() || "—")}</td>
      </tr>
      <tr>
        <th>الموقع على الخريطة</th>
        <td>${
          mapsUrl
            ? `<a class="doc-link" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener">فتح الموقع في Google Maps</a>${
                hasCoords
                  ? ` &nbsp;(<span class="ltr">${banner.latitude!.toFixed(5)}, ${banner.longitude!.toFixed(5)}</span>)`
                  : ""
              }`
            : "—"
        }</td>
      </tr>
      <tr>
        <th>رقم الواتساب</th>
        <td>${banner.whatsapp?.trim() ? `<span class="ltr">${escapeHtml(banner.whatsapp.trim())}</span>` : "—"}</td>
      </tr>
      <tr>
        <th>رقم الاتصال المباشر</th>
        <td>${banner.phone?.trim() ? `<span class="ltr">${escapeHtml(banner.phone.trim())}</span>` : "—"}</td>
      </tr>
      <tr>
        <th>الرابط الخارجي (${escapeHtml(banner.actionLabel?.trim() || "رابط")})</th>
        <td>${
          safeLink
            ? `<a class="doc-link" href="${escapeHtml(safeLink)}" target="_blank" rel="noopener"><span class="ltr">${escapeHtml(safeLink)}</span></a>`
            : "—"
        }</td>
      </tr>
    </table>

    <footer class="doc-footer">
      <div class="ft-info">
        <strong>منصة إطعام (Et'aam)</strong> — وثيقة إعلان رسمية صادرة من لوحة الإدارة.<br/>
        تاريخ الإصدار: ${dateStr} · هذه الوثيقة تُثبت بيانات الإعلان كما هي مسجلة في النظام.
      </div>
      <div class="ft-sign">
        <div class="ft-sign-line"></div>
        <strong>إدارة منصة إطعام</strong>
        <span>المرجع: ${escapeHtml(refCode)}</span>
      </div>
    </footer>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
