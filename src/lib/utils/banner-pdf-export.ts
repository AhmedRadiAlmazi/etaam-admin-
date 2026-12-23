import type { BannerRecord } from "@/types";

const THEME_LABELS: Record<BannerRecord["colorTheme"], string> = {
  emerald: "أخضر إطعام",
  cyan: "أزرق التبريد",
  amber: "عنبر الضيافة",
};

const THEME_HEX: Record<BannerRecord["colorTheme"], [string, string]> = {
  emerald: ["#156343", "#0B3B28"],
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
      dateStyle: "full",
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

function basePrintStyles(orientation: "landscape" | "portrait", refCode: string): string {
  const shortDate = escapeHtml(formatShortDate());
  return `
    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&display=swap');

    @page {
      size: A4 ${orientation};
      margin: 12mm 11mm 16mm 11mm;
      @bottom-right {
        content: "منصة إطعام (Et'aam) — تقرير رسمي • ${shortDate}";
        font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
        font-size: 8.5pt;
        color: #64748b;
      }
      @bottom-center {
        content: "رقم المرجع: ${escapeHtml(refCode)}";
        font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
        font-size: 8pt;
        color: #94a3b8;
      }
      @bottom-left {
        content: "صفحة " counter(page) " من " counter(pages);
        font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
        font-size: 8.5pt;
        font-weight: 700;
        color: #156343;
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
      background: #f1f5f3;
      color: #0f172a;
    }

    .toolbar {
      position: sticky;
      top: 0;
      z-index: 50;
      background: #0b3b28;
      color: #ffffff;
      padding: 10px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.18);
      border-bottom: 2px solid #d4a017;
    }
    .toolbar-info {
      font-size: 13px;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .toolbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .btn {
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 700;
      padding: 7px 16px;
      border-radius: 10px;
      border: none;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: transform 0.15s ease, opacity 0.15s ease;
    }
    .btn:hover { opacity: 0.92; }
    .btn:active { transform: scale(0.98); }
    .btn-gold {
      background: linear-gradient(135deg, #e5b94c 0%, #c89116 100%);
      color: #0b2419;
    }
    .btn-ghost {
      background: rgba(255, 255, 255, 0.14);
      color: #ffffff;
      border: 1px solid rgba(255, 255, 255, 0.28);
    }

    .page-sheet {
      background: #ffffff;
      margin: 18px auto;
      padding: 20px 24px 24px;
      max-width: ${orientation === "landscape" ? "1120px" : "820px"};
      border-radius: 16px;
      box-shadow: 0 12px 38px rgba(11, 59, 40, 0.12);
      border: 1px solid #d8e5de;
      position: relative;
      overflow: hidden;
    }

    /* Luxury Header */
    .report-header {
      background: linear-gradient(135deg, #093020 0%, #156343 58%, #0e462f 100%);
      color: #ffffff;
      border-radius: 16px;
      padding: 20px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 18px;
      position: relative;
      overflow: hidden;
      border-bottom: 4px solid #d4a017;
    }
    .report-header::before {
      content: "";
      position: absolute;
      inset-inline-start: -40px;
      top: -40px;
      width: 180px;
      height: 180px;
      border-radius: 999px;
      background: radial-gradient(circle, rgba(212, 160, 23, 0.22) 0%, transparent 70%);
      pointer-events: none;
    }
    .brand-block {
      display: flex;
      align-items: center;
      gap: 14px;
      position: relative;
      z-index: 1;
    }
    .logo-wrap {
      width: 60px;
      height: 60px;
      border-radius: 14px;
      background: #ffffff;
      padding: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 6px 16px rgba(0, 0, 0, 0.2);
      border: 2px solid #e5b94c;
      flex-shrink: 0;
    }
    .logo-wrap img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .brand-title {
      font-size: 20px;
      font-weight: 900;
      margin: 0;
      letter-spacing: -0.2px;
      line-height: 1.25;
    }
    .brand-subtitle {
      font-size: 11.5px;
      color: #d6ede2;
      margin: 2px 0 0;
      font-weight: 500;
    }
    .doc-badge {
      display: inline-block;
      margin-top: 6px;
      padding: 2px 10px;
      border-radius: 999px;
      background: rgba(212, 160, 23, 0.2);
      border: 1px solid rgba(229, 185, 76, 0.55);
      color: #fbe5a2;
      font-size: 10.5px;
      font-weight: 800;
    }

    .meta-block {
      text-align: left;
      position: relative;
      z-index: 1;
      font-size: 11px;
      color: #e6f4ee;
      line-height: 1.75;
      background: rgba(0, 0, 0, 0.16);
      padding: 10px 14px;
      border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      min-width: 215px;
    }
    .meta-block strong {
      color: #fbe5a2;
      font-weight: 800;
    }

    .gold-rule {
      height: 2px;
      background: linear-gradient(90deg, transparent 0%, #d4a017 20%, #f3d27a 50%, #d4a017 80%, transparent 100%);
      margin: 16px 0;
    }

    /* Footer signature block */
    .report-footer {
      margin-top: 20px;
      padding-top: 12px;
      border-top: 2px solid #d4a017;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      font-size: 10.5px;
      color: #475569;
      page-break-inside: avoid;
    }
    .footer-brand {
      font-weight: 800;
      color: #156343;
      font-size: 11.5px;
    }
    .footer-note {
      color: #64748b;
      margin-top: 2px;
    }
    .stamp-box {
      border: 1.5px dashed #156343;
      background: #f0f9f4;
      color: #0e462f;
      border-radius: 12px;
      padding: 8px 16px;
      text-align: center;
      min-width: 175px;
    }
    .stamp-box .stamp-title {
      font-size: 10.5px;
      font-weight: 800;
      color: #156343;
    }
    .stamp-box .stamp-sub {
      font-size: 9.5px;
      color: #475569;
      margin-top: 2px;
    }

    @media print {
      html, body {
        background: #ffffff !important;
      }
      .toolbar {
        display: none !important;
      }
      .page-sheet {
        margin: 0 !important;
        padding: 0 !important;
        max-width: 100% !important;
        box-shadow: none !important;
        border: none !important;
        border-radius: 0 !important;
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
      const [c1, c2] = THEME_HEX[b.colorTheme];
      const preview = b.imageUrl
        ? `<img src="${escapeHtml(b.imageUrl)}" alt="" class="thumb" />`
        : `<div class="thumb-text" style="background:linear-gradient(135deg,${c1},${c2});">${escapeHtml(
            b.badge || "بنر نصي"
          )}</div>`;

      const displayTitle = b.title.trim() || b.advertiserName?.trim() || "بنر صورة فقط";
      const subText = b.body.trim() || b.details?.trim().slice(0, 90) || "";
      const safeLink = safeHref(b.actionUrl);

      const contactParts: string[] = [];
      if (b.whatsapp?.trim()) {
        contactParts.push(`<div class="ltr-chip">واتساب: ${escapeHtml(b.whatsapp)}</div>`);
      }
      if (b.phone?.trim()) {
        contactParts.push(`<div class="ltr-chip">هاتف: ${escapeHtml(b.phone)}</div>`);
      }
      if (safeLink) {
        contactParts.push(
          `<a class="link-chip" href="${escapeHtml(safeLink)}" target="_blank" rel="noopener">${escapeHtml(
            b.actionLabel?.trim() || "رابط خارجي"
          )}</a>`
        );
      }

      const locParts: string[] = [];
      if (b.locationText?.trim()) locParts.push(escapeHtml(b.locationText.trim()));
      if (b.latitude !== null && b.latitude !== undefined && b.longitude !== null && b.longitude !== undefined) {
        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${b.latitude},${b.longitude}`;
        locParts.push(
          `<a class="map-chip" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener">${b.latitude.toFixed(
            4
          )}, ${b.longitude.toFixed(4)}</a>`
        );
      }

      return `
        <tr>
          <td class="col-idx">${idx + 1}</td>
          <td class="col-preview">${preview}</td>
          <td class="col-title">
            <div class="row-title">${escapeHtml(displayTitle)}</div>
            ${subText ? `<div class="row-sub">${escapeHtml(subText)}</div>` : ""}
            <div class="pill-row">
              <span class="pill ${b.imageUrl ? "pill-img" : "pill-txt"}">${
        b.imageUrl ? "صورة" : `نصي • ${escapeHtml(THEME_LABELS[b.colorTheme])}`
      }</span>
              ${b.isAd ? `<span class="pill pill-ad">إعلان تجاري</span>` : ""}
              ${b.badge?.trim() ? `<span class="pill pill-badge">${escapeHtml(b.badge)}</span>` : ""}
            </div>
          </td>
          <td class="col-adv">
            ${
              b.advertiserName?.trim()
                ? `<div class="adv-name">${escapeHtml(b.advertiserName.trim())}</div>`
                : `<span class="muted">—</span>`
            }
          </td>
          <td class="col-loc">
            ${locParts.length ? locParts.join("") : `<span class="muted">—</span>`}
          </td>
          <td class="col-contact">
            ${contactParts.length ? contactParts.join("") : `<span class="muted">—</span>`}
          </td>
          <td class="col-order">#${escapeHtml(b.sortOrder)}</td>
          <td class="col-status">
            <span class="status-pill ${b.isActive ? "is-on" : "is-off"}">${
        b.isActive ? "مفعّل" : "مخفي"
      }</span>
          </td>
        </tr>
      `;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>تقرير البنرات والإعلانات — منصة إطعام (${escapeHtml(refCode)})</title>
  <style>
    ${basePrintStyles("landscape", refCode)}

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }
    .kpi-card {
      background: linear-gradient(180deg, #ffffff 0%, #f6fbf8 100%);
      border: 1px solid #d4e6dc;
      border-top: 3px solid #156343;
      border-radius: 12px;
      padding: 10px 12px;
      text-align: center;
      page-break-inside: avoid;
    }
    .kpi-card.gold { border-top-color: #d4a017; }
    .kpi-card.slate { border-top-color: #64748b; }
    .kpi-val {
      font-size: 20px;
      font-weight: 900;
      color: #0b3b28;
      line-height: 1.2;
      font-variant-numeric: tabular-nums;
    }
    .kpi-card.gold .kpi-val { color: #9a6b08; }
    .kpi-card.slate .kpi-val { color: #475569; }
    .kpi-label {
      font-size: 10px;
      font-weight: 700;
      color: #475569;
      margin-top: 2px;
    }

    .filter-note {
      background: #f8faf9;
      border: 1px solid #dce8e1;
      border-right: 4px solid #d4a017;
      border-radius: 10px;
      padding: 7px 12px;
      font-size: 10.5px;
      color: #334155;
      margin-bottom: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      border: 1px solid #cfe0d6;
      border-radius: 12px;
      overflow: hidden;
      font-size: 10.5px;
    }
    thead {
      display: table-header-group;
    }
    thead th {
      background: #0e462f;
      color: #ffffff;
      font-weight: 800;
      font-size: 10.5px;
      padding: 10px 8px;
      text-align: right;
      border-bottom: 2px solid #d4a017;
      white-space: nowrap;
    }
    tbody tr {
      page-break-inside: avoid;
    }
    tbody tr:nth-child(even) td {
      background: #f8fbf9;
    }
    tbody td {
      padding: 9px 8px;
      border-bottom: 1px solid #e2ece6;
      vertical-align: middle;
    }
    tbody tr:last-child td {
      border-bottom: none;
    }

    .col-idx { width: 30px; text-align: center; font-weight: 800; color: #64748b; }
    .col-preview { width: 98px; }
    .col-order { width: 52px; text-align: center; font-weight: 800; color: #0e462f; font-variant-numeric: tabular-nums; }
    .col-status { width: 68px; text-align: center; }
    .col-adv { width: 120px; }
    .col-loc { width: 145px; font-size: 9.8px; color: #334155; }
    .col-contact { width: 140px; font-size: 9.5px; }

    .thumb {
      width: 88px;
      height: 38px;
      border-radius: 7px;
      object-fit: cover;
      display: block;
      border: 1px solid #cbd5e1;
    }
    .thumb-text {
      width: 88px;
      height: 38px;
      border-radius: 7px;
      color: #ffffff;
      font-size: 9.5px;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 2px 5px;
    }

    .row-title { font-weight: 800; font-size: 11px; color: #0f172a; }
    .row-sub {
      font-size: 9.6px;
      color: #475569;
      margin-top: 2px;
      line-height: 1.45;
      max-width: 260px;
    }
    .pill-row { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
    .pill {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 999px;
      font-size: 8.8px;
      font-weight: 700;
    }
    .pill-img { background: #e0f2fe; color: #075985; }
    .pill-txt { background: #e7f6ee; color: #0e462f; }
    .pill-ad { background: #fef3c7; color: #92400e; border: 1px solid #f59e0b66; }
    .pill-badge { background: #f1f5f9; color: #334155; }

    .adv-name { font-weight: 800; color: #0b3b28; font-size: 10.5px; }
    .ltr-chip { direction: ltr; text-align: right; unicode-bidi: embed; color: #1e293b; margin-bottom: 2px; font-weight: 600; }
    .link-chip, .map-chip {
      display: inline-block;
      margin-top: 2px;
      color: #156343;
      text-decoration: none;
      font-weight: 700;
      font-size: 9.3px;
      border-bottom: 1px dotted #156343;
    }
    .muted { color: #94a3b8; }

    .status-pill {
      display: inline-block;
      padding: 2px 9px;
      border-radius: 999px;
      font-size: 9.5px;
      font-weight: 800;
    }
    .status-pill.is-on { background: #dcfce7; color: #166534; }
    .status-pill.is-off { background: #f1f5f9; color: #475569; }

    .empty-box {
      text-align: center;
      padding: 36px 20px;
      color: #64748b;
      font-size: 13px;
      border: 1px dashed #cbd5e1;
      border-radius: 12px;
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="toolbar-info">
      <span>معاينة التقرير الرسمي — البنرات والإعلانات (${total})</span>
    </div>
    <div class="toolbar-actions">
      <button class="btn btn-gold" onclick="window.print()">طباعة / حفظ كـ PDF</button>
      <button class="btn btn-ghost" onclick="window.close()">إغلاق</button>
    </div>
  </div>

  <div class="page-sheet">
    <header class="report-header">
      <div class="brand-block">
        <div class="logo-wrap">
          <img src="${logoUrl}" alt="شعار إطعام" onerror="this.style.display='none'" />
        </div>
        <div>
          <h1 class="brand-title">منصة إطعام — تقرير البنرات والإعلانات</h1>
          <p class="brand-subtitle">كشف تفصيلي شامل للبنرات الترحيبية والإعلانات التجارية داخل التطبيق</p>
          <span class="doc-badge">نسخة رسمية معتمدة • لوحة الإدارة</span>
        </div>
      </div>
      <div class="meta-block">
        <div>رقم المرجع: <strong>${escapeHtml(refCode)}</strong></div>
        <div>تاريخ الإصدار: <strong>${dateStr}</strong></div>
        <div>إجمالي السجلات: <strong>${total} بنر</strong></div>
      </div>
    </header>

    <div class="gold-rule"></div>

    <section class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-val">${total}</div>
        <div class="kpi-label">إجمالي البنرات</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-val">${activeCount}</div>
        <div class="kpi-label">مفعّل حالياً</div>
      </div>
      <div class="kpi-card slate">
        <div class="kpi-val">${inactiveCount}</div>
        <div class="kpi-label">مخفي / متوقف</div>
      </div>
      <div class="kpi-card gold">
        <div class="kpi-val">${commercialCount}</div>
        <div class="kpi-label">إعلانات تجارية</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-val">${clickableCount}</div>
        <div class="kpi-label">تفتح تفاصيل معلن</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-val">${imageCount}</div>
        <div class="kpi-label">بنرات صور</div>
      </div>
    </section>

    <div class="filter-note">
      <span><strong>نطاق التقرير:</strong> ${escapeHtml(filterSummary || "جميع البنرات المضافة في النظام")}</span>
      <span><strong>ملاحظة:</strong> جميع الروابط وأرقام المواقع تفاعلية داخل ملف PDF</span>
    </div>

    ${
      banners.length === 0
        ? `<div class="empty-box">لا توجد بنرات مطابقة لعرضها في هذا التقرير.</div>`
        : `
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>المعاينة</th>
            <th>العنوان والوصف</th>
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

    <footer class="report-footer">
      <div>
        <div class="footer-brand">منصة إطعام (Et'aam) — لحفظ النعمة والتكافل المجتمعي الذكي</div>
        <div class="footer-note">تم توليد هذا التقرير آلياً من لوحة إدارة إطعام • البيانات تعكس الحالة الفعلية لحظة الإصدار • ${dateStr}</div>
      </div>
      <div class="stamp-box">
        <div class="stamp-title">إدارة منصة إطعام</div>
        <div class="stamp-sub">المرجع: ${escapeHtml(refCode)}</div>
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
  const win = window.open("", "_blank", "width=900,height=920");
  if (!win) return false;

  const refCode = buildReferenceCode("ETM-AD");
  const dateStr = escapeHtml(formatArabicDateTime());
  const logoUrl = escapeHtml(getLogoUrl());
  const [c1, c2] = THEME_HEX[banner.colorTheme];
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
  <title>بطاقة إعلان — ${escapeHtml(displayTitle)} (${escapeHtml(refCode)})</title>
  <style>
    ${basePrintStyles("portrait", refCode)}

    .hero-box {
      border-radius: 16px;
      overflow: hidden;
      border: 1px solid #d4e6dc;
      margin-bottom: 16px;
      page-break-inside: avoid;
    }
    .hero-img {
      width: 100%;
      max-height: 240px;
      object-fit: cover;
      display: block;
    }
    .hero-gradient {
      background: linear-gradient(135deg, ${c1} 0%, ${c2} 100%);
      color: #ffffff;
      padding: 28px 24px;
    }
    .hero-gradient h2 { margin: 8px 0 6px; font-size: 22px; font-weight: 900; }
    .hero-gradient p { margin: 0; font-size: 13.5px; opacity: 0.94; line-height: 1.6; }

    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
    .chip {
      padding: 3px 11px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
    }
    .chip-on { background: #dcfce7; color: #166534; }
    .chip-off { background: #f1f5f9; color: #475569; }
    .chip-ad { background: #fef3c7; color: #92400e; border: 1px solid #f59e0b66; }
    .chip-meta { background: #e7f6ee; color: #0e462f; }

    .section-card {
      background: #f8fbf9;
      border: 1px solid #d4e6dc;
      border-radius: 14px;
      padding: 14px 18px;
      margin-bottom: 12px;
      page-break-inside: avoid;
    }
    .section-title {
      font-size: 13px;
      font-weight: 900;
      color: #0b3b28;
      margin: 0 0 8px;
      padding-bottom: 6px;
      border-bottom: 1.5px solid #e2ece6;
    }
    .detail-text {
      font-size: 13px;
      line-height: 1.85;
      color: #1e293b;
      white-space: pre-wrap;
      margin: 0;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
    }
    .info-item {
      background: #ffffff;
      border: 1px solid #e2ece6;
      border-radius: 10px;
      padding: 10px 12px;
    }
    .info-label { font-size: 10px; font-weight: 700; color: #64748b; }
    .info-value {
      font-size: 12.5px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 2px;
      word-break: break-word;
    }
    .info-value a { color: #156343; text-decoration: none; }
    .ltr { direction: ltr; text-align: right; unicode-bidi: embed; }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="toolbar-info">بطاقة الإعلان الرسمية — ${escapeHtml(displayTitle)}</div>
    <div class="toolbar-actions">
      <button class="btn btn-gold" onclick="window.print()">طباعة / حفظ كـ PDF</button>
      <button class="btn btn-ghost" onclick="window.close()">إغلاق</button>
    </div>
  </div>

  <div class="page-sheet">
    <header class="report-header">
      <div class="brand-block">
        <div class="logo-wrap">
          <img src="${logoUrl}" alt="شعار إطعام" onerror="this.style.display='none'" />
        </div>
        <div>
          <h1 class="brand-title">وثيقة تفاصيل الإعلان</h1>
          <p class="brand-subtitle">منصة إطعام — عرض البنر الرسمي داخل الشاشة الرئيسية للتطبيق</p>
          <span class="doc-badge">${banner.isAd ? "إعلان تجاري معتمد" : "بنر رسمي"}</span>
        </div>
      </div>
      <div class="meta-block">
        <div>رقم المرجع: <strong>${escapeHtml(refCode)}</strong></div>
        <div>المعرف: <strong>${escapeHtml(banner.id)}</strong></div>
        <div>تاريخ الإصدار: <strong>${dateStr}</strong></div>
      </div>
    </header>

    <div class="gold-rule"></div>

    <div class="chips">
      <span class="chip ${banner.isActive ? "chip-on" : "chip-off"}">${
    banner.isActive ? "الحالة: مفعّل في التطبيق" : "الحالة: مخفي / متوقف"
  }</span>
      ${banner.isAd ? `<span class="chip chip-ad">شارة: إعلان</span>` : ""}
      <span class="chip chip-meta">ترتيب الظهور: #${escapeHtml(banner.sortOrder)}</span>
      <span class="chip chip-meta">${
        banner.imageUrl ? "النوع: بنر صورة" : `النوع: بنر نصي (${escapeHtml(THEME_LABELS[banner.colorTheme])})`
      }</span>
      ${banner.badge?.trim() ? `<span class="chip chip-meta">${escapeHtml(banner.badge)}</span>` : ""}
    </div>

    <div class="hero-box">
      ${
        banner.imageUrl
          ? `<img src="${escapeHtml(banner.imageUrl)}" alt="${escapeHtml(displayTitle)}" class="hero-img" />`
          : `<div class="hero-gradient">
              ${banner.badge?.trim() ? `<span class="chip chip-ad">${escapeHtml(banner.badge)}</span>` : ""}
              <h2>${escapeHtml(displayTitle)}</h2>
              ${banner.body?.trim() ? `<p>${escapeHtml(banner.body)}</p>` : ""}
            </div>`
      }
    </div>

    <div class="section-card">
      <h3 class="section-title">بيانات الإعلان الأساسية</h3>
      <div class="info-grid">
        <div class="info-item">
          <div class="info-label">اسم المعلن / الجهة</div>
          <div class="info-value">${escapeHtml(banner.advertiserName?.trim() || "—")}</div>
        </div>
        <div class="info-item">
          <div class="info-label">عنوان البنر</div>
          <div class="info-value">${escapeHtml(displayTitle)}</div>
        </div>
        ${
          banner.body?.trim()
            ? `<div class="info-item" style="grid-column: span 2;">
                <div class="info-label">النص المختصر</div>
                <div class="info-value">${escapeHtml(banner.body)}</div>
              </div>`
            : ""
        }
      </div>
    </div>

    ${
      banner.details?.trim()
        ? `<div class="section-card">
            <h3 class="section-title">تفاصيل الإعلان والعرض</h3>
            <p class="detail-text">${escapeHtml(banner.details.trim())}</p>
          </div>`
        : ""
    }

    <div class="section-card">
      <h3 class="section-title">الموقع وقنوات التواصل</h3>
      <div class="info-grid">
        <div class="info-item">
          <div class="info-label">وصف الموقع</div>
          <div class="info-value">${escapeHtml(banner.locationText?.trim() || "—")}</div>
        </div>
        <div class="info-item">
          <div class="info-label">رابط الخريطة</div>
          <div class="info-value">${
            mapsUrl
              ? `<a href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener">فتح في Google Maps</a>`
              : "—"
          }</div>
        </div>
        <div class="info-item">
          <div class="info-label">رقم الواتساب</div>
          <div class="info-value ltr">${escapeHtml(banner.whatsapp?.trim() || "—")}</div>
        </div>
        <div class="info-item">
          <div class="info-label">رقم الاتصال المباشر</div>
          <div class="info-value ltr">${escapeHtml(banner.phone?.trim() || "—")}</div>
        </div>
        <div class="info-item" style="grid-column: span 2;">
          <div class="info-label">الرابط الخارجي (${escapeHtml(banner.actionLabel?.trim() || "رابط")})</div>
          <div class="info-value ltr">${
            safeLink
              ? `<a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener">${escapeHtml(safeLink)}</a>`
              : "—"
          }</div>
        </div>
      </div>
    </div>

    <footer class="report-footer">
      <div>
        <div class="footer-brand">منصة إطعام (Et'aam) — لحفظ النعمة والتكافل المجتمعي الذكي</div>
        <div class="footer-note">هذه الوثيقة تثبت بيانات وتفاصيل الإعلان المسجل في لوحة إدارة إطعام • ${dateStr}</div>
      </div>
      <div class="stamp-box">
        <div class="stamp-title">إدارة منصة إطعام</div>
        <div class="stamp-sub">المرجع: ${escapeHtml(refCode)}</div>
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
