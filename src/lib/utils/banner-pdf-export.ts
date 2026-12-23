import type { BannerRecord } from "@/types";
import { getBannerScheduleInfo, formatArabicDays } from "./banner-schedule";

const THEME_LABELS: Record<BannerRecord["colorTheme"], string> = {
  emerald: "النمط الأساسي",
  cyan: "أزرق التبريد",
  amber: "العنبر الدافئ",
};

// Official Et'aam 3.0 Brand Tokens ("Sunset Coral & Midnight Indigo" — Warm Porcelain)
const BRAND = {
  indigo: "#1E1B4B",
  indigoAccent: "#4F46E5",
  coral: "#F97316",
  coralDark: "#EA580C",
  coralSoft: "#FFF1EB",
  paper: "#FFFFFF",
  canvas: "#F8F7F5",
  soft: "#F1EFEA",
  rowAlt: "#FAF9F7",
  border: "#E7E3DC",
  borderStrong: "#D6D0C6",
  ink: "#111322",
  inkMuted: "#646880",
};

// Faithful preview gradients matching the actual mobile banner widget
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

function calcCtr(impressions: number, clicks: number): string {
  if (!impressions || impressions <= 0) return "0.0%";
  return `${((clicks / impressions) * 100).toFixed(1)}%`;
}

function formatCampaignPeriod(b: BannerRecord): string {
  const s = b.startAt?.trim();
  const e = b.endAt?.trim();
  if (s && e) return `من ${s} إلى ${e}`;
  if (s) return `من ${s} (مفتوح)`;
  if (e) return `حتى ${e}`;
  return "غير محدد (مفتوح)";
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

async function waitForImages(doc: Document, timeoutMs = 4500): Promise<void> {
  const imgs = Array.from(doc.querySelectorAll("img"));
  if (imgs.length === 0) return;

  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) {
            if (img.naturalWidth === 0) {
              img.setAttribute("data-broken", "1");
            }
            resolve();
            return;
          }
          const timer = window.setTimeout(() => {
            img.setAttribute("data-broken", "1");
            resolve();
          }, timeoutMs);
          img.addEventListener("load", () => {
            window.clearTimeout(timer);
            resolve();
          });
          img.addEventListener("error", () => {
            window.clearTimeout(timer);
            img.setAttribute("data-broken", "1");
            resolve();
          });
        })
    )
  );

  // Replace broken / CORS-blocked images cleanly so html2canvas never taints
  for (const img of imgs) {
    if (img.getAttribute("data-broken") === "1") {
      const placeholder = doc.createElement("div");
      placeholder.style.width = img.clientWidth ? `${img.clientWidth}px` : "82px";
      placeholder.style.height = img.clientHeight ? `${img.clientHeight}px` : "36px";
      placeholder.style.background = BRAND.soft;
      placeholder.style.border = `1px solid ${BRAND.border}`;
      placeholder.style.color = BRAND.inkMuted;
      placeholder.style.fontSize = "9px";
      placeholder.style.fontWeight = "700";
      placeholder.style.display = "flex";
      placeholder.style.alignItems = "center";
      placeholder.style.justifyContent = "center";
      placeholder.style.borderRadius = "3px";
      placeholder.textContent = "صورة البنر";
      img.replaceWith(placeholder);
    }
  }
}

async function renderFooterStrip(
  doc: Document,
  html2canvasFn: typeof import("html2canvas").default,
  widthPx: number,
  refCode: string,
  pageNum: number,
  totalPages: number
): Promise<string> {
  const footer = doc.createElement("div");
  footer.style.width = `${widthPx}px`;
  footer.style.padding = "8px 0 4px";
  footer.style.background = "#ffffff";
  footer.style.borderTop = `1px solid ${BRAND.border}`;
  footer.style.display = "flex";
  footer.style.alignItems = "center";
  footer.style.justifyContent = "space-between";
  footer.style.fontFamily = '"Cairo", "Segoe UI", Tahoma, Arial, sans-serif';
  footer.style.fontSize = "10px";
  footer.style.direction = "rtl";
  footer.style.color = BRAND.inkMuted;
  footer.innerHTML = `
    <div>منصة إطعام (Et'aam) &nbsp;|&nbsp; ${escapeHtml(formatShortDate())}</div>
    <div>المرجع: <strong style="color:${BRAND.indigo};">${escapeHtml(refCode)}</strong></div>
    <div style="color:${BRAND.indigo};font-weight:700;">صفحة ${pageNum} من ${totalPages}</div>
  `;
  doc.body.appendChild(footer);
  try {
    const c = await html2canvasFn(footer, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      allowTaint: false,
      logging: false,
    });
    return c.toDataURL("image/png");
  } finally {
    footer.remove();
  }
}

async function renderHtmlToDirectPdf(options: {
  html: string;
  orientation: "landscape" | "portrait";
  widthPx: number;
  filename: string;
  refCode: string;
}): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf"),
  ]);

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-12000px";
  iframe.style.top = "0";
  iframe.style.width = `${options.widthPx + 80}px`;
  iframe.style.height = "1200px";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument;
    if (!doc) throw new Error("تعذر تهيئة محرك توليد PDF");

    doc.open();
    doc.write(options.html);
    doc.close();

    // Wait for Cairo font & images inside iframe
    await new Promise((r) => window.setTimeout(r, 120));
    if (doc.fonts?.ready) {
      await Promise.race([
        doc.fonts.ready,
        new Promise((r) => window.setTimeout(r, 3500)),
      ]);
    }
    await waitForImages(doc);

    const target = doc.getElementById("pdf-root");
    if (!target) throw new Error("تعذر العثور على محتوى التقرير");

    const canvas = await html2canvas(target, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: "#ffffff",
      logging: false,
      width: target.scrollWidth,
      height: target.scrollHeight,
      windowWidth: options.widthPx + 80,
    });

    const pdf = new jsPDF({
      orientation: options.orientation,
      unit: "mm",
      format: "a4",
      compress: true,
    });

    const pageWidthMm = pdf.internal.pageSize.getWidth();
    const pageHeightMm = pdf.internal.pageSize.getHeight();
    const marginX = 10;
    const marginTop = 9;
    const footerHeightMm = 9;
    const marginBottom = 6 + footerHeightMm;

    const printableWidthMm = pageWidthMm - marginX * 2;
    const printableHeightMm = pageHeightMm - marginTop - marginBottom;

    // Slice source canvas into exact A4 page heights
    const pxPerMm = canvas.width / printableWidthMm;
    const sliceHeightPx = Math.max(1, Math.floor(printableHeightMm * pxPerMm));
    const totalPages = Math.max(1, Math.ceil(canvas.height / sliceHeightPx));

    for (let page = 0; page < totalPages; page++) {
      if (page > 0) pdf.addPage();

      const sy = page * sliceHeightPx;
      const sh = Math.min(sliceHeightPx, canvas.height - sy);

      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = canvas.width;
      pageCanvas.height = sh;
      const ctx = pageCanvas.getContext("2d");
      if (!ctx) continue;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      ctx.drawImage(canvas, 0, sy, canvas.width, sh, 0, 0, canvas.width, sh);

      const pageImgData = pageCanvas.toDataURL("image/jpeg", 0.94);
      const renderedHeightMm = sh / pxPerMm;
      pdf.addImage(
        pageImgData,
        "JPEG",
        marginX,
        marginTop,
        printableWidthMm,
        renderedHeightMm,
        undefined,
        "FAST"
      );

      // Authentic Arabic running footer rendered natively via Cairo font
      const footerData = await renderFooterStrip(
        doc,
        html2canvas,
        options.widthPx,
        options.refCode,
        page + 1,
        totalPages
      );
      pdf.addImage(
        footerData,
        "PNG",
        marginX,
        pageHeightMm - footerHeightMm - 3,
        printableWidthMm,
        footerHeightMm,
        undefined,
        "FAST"
      );
    }

    pdf.save(options.filename);
  } finally {
    iframe.remove();
  }
}

function baseDocumentStyles(widthPx: number): string {
  return `
    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800&display=swap');
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      direction: rtl;
      background: #ffffff;
      color: ${BRAND.ink};
      font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
      font-size: 11px;
      line-height: 1.5;
    }
    #pdf-root {
      width: ${widthPx}px;
      padding: 16px 22px 18px;
      background: #ffffff;
    }
    .letterhead {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 20px;
      padding-bottom: 14px;
    }
    .lh-brand { display: flex; align-items: center; gap: 12px; }
    .lh-logo { width: 52px; height: 52px; object-fit: contain; flex-shrink: 0; }
    .lh-org { font-size: 19px; font-weight: 800; color: ${BRAND.indigo}; margin: 0; line-height: 1.2; }
    .lh-org span { font-weight: 600; font-size: 13px; color: ${BRAND.coralDark}; margin-inline-start: 6px; }
    .lh-tagline { font-size: 10.8px; color: ${BRAND.inkMuted}; margin: 2px 0 0; }
    .lh-meta { border-collapse: collapse; font-size: 10.2px; min-width: 225px; }
    .lh-meta td { padding: 2px 0; vertical-align: top; }
    .lh-meta td.k { color: ${BRAND.inkMuted}; padding-inline-end: 12px; font-weight: 600; white-space: nowrap; }
    .lh-meta td.v { color: ${BRAND.ink}; font-weight: 700; text-align: left; white-space: nowrap; }
    .brand-rule { display: flex; height: 3px; width: 100%; margin-bottom: 16px; background: ${BRAND.indigo}; }
    .brand-rule .accent { width: 105px; background: ${BRAND.coral}; }
    .doc-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; margin-bottom: 12px; }
    .doc-title { font-size: 16.5px; font-weight: 800; color: ${BRAND.indigo}; margin: 0; }
    .doc-scope { font-size: 10px; color: ${BRAND.inkMuted}; font-weight: 500; }
    .doc-footer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1px solid ${BRAND.border};
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 20px;
      position: relative;
    }
    .doc-footer::before {
      content: "";
      position: absolute;
      top: -1px;
      right: 0;
      width: 80px;
      height: 2px;
      background: ${BRAND.coral};
    }
    .ft-info { font-size: 9.5px; color: ${BRAND.inkMuted}; line-height: 1.65; }
    .ft-info strong { color: ${BRAND.indigo}; font-weight: 700; }
    .ft-sign { text-align: center; min-width: 165px; font-size: 9.6px; color: ${BRAND.inkMuted}; }
    .ft-sign-line { border-bottom: 1px solid ${BRAND.indigo}; height: 20px; margin-bottom: 4px; }
    .ft-sign strong { color: ${BRAND.indigo}; font-weight: 700; display: block; font-size: 10px; }
  `;
}

export async function downloadBannersReportPdf(
  banners: BannerRecord[],
  filterSummary?: string
): Promise<void> {
  const refCode = buildReferenceCode("ETM-BNR");
  const dateStr = escapeHtml(formatArabicDateTime());
  const dateStamp = new Date().toISOString().slice(0, 10);
  const logoUrl = escapeHtml(getLogoUrl());
  const widthPx = 1040;

  const total = banners.length;
  const activeCount = banners.filter((b) => b.isActive).length;
  const commercialCount = banners.filter((b) => b.isAd).length;
  const totalImpressions = banners.reduce((acc, b) => acc + (b.impressionsCount ?? 0), 0);
  const totalClicks = banners.reduce((acc, b) => acc + (b.clicksCount ?? 0), 0);
  const avgCtr = calcCtr(totalImpressions, totalClicks);

  const rowsHtml = banners
    .map((b, idx) => {
      const [c1, c2] = BANNER_PREVIEW_HEX[b.colorTheme];
      const preview = b.imageUrl
        ? `<img src="${escapeHtml(b.imageUrl)}" crossorigin="anonymous" alt="" class="thumb" />`
        : `<div class="thumb-txt" style="background:linear-gradient(135deg,${c1},${c2});">${escapeHtml(
            b.badge || "بنر نصي"
          )}</div>`;

      const displayTitle =
        b.title.trim() || b.advertiserName?.trim() || "بنر صورة";
      const subText = b.body.trim() || b.details?.trim().slice(0, 90) || "";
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
        locLines.push(
          `<span class="ltr muted-sm">${b.latitude.toFixed(4)}, ${b.longitude.toFixed(4)}</span>`
        );
      }

      const contactLines: string[] = [];
      if (b.whatsapp?.trim()) {
        contactLines.push(
          `<div><span class="lbl">واتساب:</span> <span class="ltr">${escapeHtml(b.whatsapp.trim())}</span></div>`
        );
      }
      if (b.phone?.trim()) {
        contactLines.push(
          `<div><span class="lbl">هاتف:</span> <span class="ltr">${escapeHtml(b.phone.trim())}</span></div>`
        );
      }
      if (safeHref(b.actionUrl)) {
        contactLines.push(
          `<div style="color:${BRAND.indigoAccent};font-weight:700;">${escapeHtml(
            b.actionLabel?.trim() || "رابط خارجي"
          )}</div>`
        );
      }

      return `
        <tr>
          <td class="c-idx">${idx + 1}</td>
          <td class="c-prev">${preview}</td>
          <td>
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
          <td class="c-loc">${locLines.length ? locLines.join("<br/>") : `<span class="dash">—</span>`}</td>
          <td class="c-contact">${contactLines.length ? contactLines.join("") : `<span class="dash">—</span>`}</td>
          <td class="c-stat">
            <div><span class="lbl">مشاهدة:</span> <strong>${(b.impressionsCount ?? 0).toLocaleString("en-US")}</strong></div>
            <div><span class="lbl">نقرة:</span> <strong>${(b.clicksCount ?? 0).toLocaleString("en-US")}</strong></div>
            <div style="color:${BRAND.coralDark};font-weight:700;">CTR: ${calcCtr(b.impressionsCount ?? 0, b.clicksCount ?? 0)}</div>
            ${
              (b.postContractImpressions ?? 0) > 0 || (b.postContractClicks ?? 0) > 0
                ? `<div style="color:#b91c1c;font-size:8.4px;font-weight:700;">بعد العقد: ${b.postContractImpressions ?? 0}م / ${b.postContractClicks ?? 0}ن</div>`
                : ""
            }
          </td>
          <td class="c-order">${escapeHtml(b.sortOrder)}</td>
          <td class="c-status">
            <span class="st ${b.isActive ? "st-on" : "st-off"}">
              <span class="dot"></span>${escapeHtml(getBannerScheduleInfo(b).shortStatus)}
            </span>
            <div style="font-size:8.2px;color:${BRAND.inkMuted};margin-top:2px;white-space:normal;line-height:1.3;">${escapeHtml(
              getBannerScheduleInfo(b).badgeText
            )}</div>
          </td>
        </tr>
      `;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <style>
    ${baseDocumentStyles(widthPx)}
    .summary-strip {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      border: 1px solid ${BRAND.border};
      background: ${BRAND.canvas};
      margin-bottom: 14px;
    }
    .sum-item { padding: 9px 10px; text-align: center; border-inline-start: 1px solid ${BRAND.border}; }
    .sum-item:first-child { border-inline-start: none; }
    .sum-val { font-size: 18px; font-weight: 800; color: ${BRAND.indigo}; line-height: 1.2; }
    .sum-item.is-coral .sum-val { color: ${BRAND.coralDark}; }
    .sum-item.is-muted .sum-val { color: ${BRAND.inkMuted}; }
    .sum-lbl { font-size: 9.5px; font-weight: 600; color: ${BRAND.inkMuted}; margin-top: 2px; }
    table.data { width: 100%; border-collapse: collapse; border: 1px solid ${BRAND.borderStrong}; font-size: 10px; }
    table.data thead th {
      background: ${BRAND.indigo};
      color: #ffffff;
      font-weight: 700;
      font-size: 10px;
      padding: 8px 7px;
      text-align: right;
      border-bottom: 2.5px solid ${BRAND.coral};
      white-space: nowrap;
    }
    table.data tbody tr:nth-child(even) td { background: ${BRAND.rowAlt}; }
    table.data tbody td { padding: 7px; border-bottom: 1px solid ${BRAND.border}; vertical-align: top; }
    table.data tbody tr:last-child td { border-bottom: none; }
    .c-idx { width: 28px; text-align: center; color: ${BRAND.inkMuted}; font-weight: 700; }
    .c-prev { width: 92px; }
    .c-adv { width: 115px; color: ${BRAND.indigo}; }
    .c-loc { width: 140px; font-size: 9.4px; line-height: 1.45; }
    .c-contact { width: 145px; font-size: 9.4px; line-height: 1.5; }
    .c-stat { width: 92px; font-size: 9.2px; line-height: 1.45; white-space: nowrap; }
    .c-order { width: 46px; text-align: center; font-weight: 700; color: ${BRAND.indigo}; }
    .c-status { width: 62px; text-align: center; white-space: nowrap; }
    .thumb { width: 82px; height: 36px; object-fit: cover; display: block; border: 1px solid ${BRAND.borderStrong}; border-radius: 3px; }
    .thumb-txt { width: 82px; height: 36px; border-radius: 3px; color: #fff; font-size: 9px; font-weight: 700; display: flex; align-items: center; justify-content: center; text-align: center; padding: 2px 4px; }
    .t-main { font-weight: 800; font-size: 10.6px; color: ${BRAND.ink}; line-height: 1.35; }
    .t-sub { font-size: 9.3px; color: ${BRAND.inkMuted}; margin-top: 2px; line-height: 1.4; }
    .t-meta { font-size: 8.6px; color: ${BRAND.inkMuted}; margin-top: 3px; }
    .tag-ad { display: inline-block; margin-inline-start: 6px; padding: 0 5px; font-size: 8.6px; font-weight: 700; color: ${BRAND.coralDark}; background: ${BRAND.coralSoft}; border: 1px solid ${BRAND.coral}; border-radius: 2px; }
    .lbl { color: ${BRAND.inkMuted}; font-weight: 600; }
    .ltr { direction: ltr; unicode-bidi: embed; font-weight: 600; }
    .muted-sm { color: ${BRAND.inkMuted}; font-size: 8.8px; }
    .dash { color: #b0b5c3; }
    .st { display: inline-flex; align-items: center; gap: 4px; font-size: 9.4px; font-weight: 700; }
    .st .dot { width: 6px; height: 6px; border-radius: 999px; display: inline-block; }
    .st-on { color: ${BRAND.indigo}; }
    .st-on .dot { background: ${BRAND.coral}; }
    .st-off { color: ${BRAND.inkMuted}; }
    .st-off .dot { background: #cbd5e1; }
  </style>
</head>
<body>
  <div id="pdf-root">
    <header class="letterhead">
      <div class="lh-brand">
        <img src="${logoUrl}" crossorigin="anonymous" alt="شعار إطعام" class="lh-logo" />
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
      <div class="sum-item"><div class="sum-val">${total}</div><div class="sum-lbl">إجمالي البنرات</div></div>
      <div class="sum-item"><div class="sum-val">${activeCount}</div><div class="sum-lbl">مفعّل حالياً</div></div>
      <div class="sum-item"><div class="sum-val">${commercialCount}</div><div class="sum-lbl">إعلانات تجارية</div></div>
      <div class="sum-item is-coral"><div class="sum-val">${totalImpressions.toLocaleString("en-US")}</div><div class="sum-lbl">إجمالي المشاهدات</div></div>
      <div class="sum-item is-coral"><div class="sum-val">${totalClicks.toLocaleString("en-US")}</div><div class="sum-lbl">إجمالي النقرات</div></div>
      <div class="sum-item"><div class="sum-val">${avgCtr}</div><div class="sum-lbl">معدل التفاعل CTR</div></div>
    </section>

    <table class="data">
      <thead>
        <tr>
          <th>م</th>
          <th>المعاينة</th>
          <th>العنوان والتفاصيل</th>
          <th>المعلن</th>
          <th>الموقع</th>
          <th>التواصل والروابط</th>
          <th>الأداء</th>
          <th>الترتيب</th>
          <th>الحالة</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <footer class="doc-footer">
      <div class="ft-info">
        <strong>منصة إطعام (Et'aam)</strong> — صُدرت هذه الوثيقة من لوحة الإدارة الرسمية.<br/>
        البيانات تعكس حالة البنرات لحظة الإصدار (${dateStr}).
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

  await renderHtmlToDirectPdf({
    html,
    orientation: "landscape",
    widthPx,
    filename: `etaam-banners-${dateStamp}.pdf`,
    refCode,
  });
}

export async function downloadSingleBannerPdf(banner: BannerRecord): Promise<void> {
  const refCode = buildReferenceCode("ETM-AD");
  const dateStr = escapeHtml(formatArabicDateTime());
  const dateStamp = new Date().toISOString().slice(0, 10);
  const logoUrl = escapeHtml(getLogoUrl());
  const widthPx = 740;
  const [c1, c2] = BANNER_PREVIEW_HEX[banner.colorTheme];
  const displayTitle =
    banner.title.trim() || banner.advertiserName?.trim() || "إعلان / بنر داخل التطبيق";
  const safeLink = safeHref(banner.actionUrl);
  const hasCoords =
    banner.latitude !== null &&
    banner.latitude !== undefined &&
    banner.longitude !== null &&
    banner.longitude !== undefined;
  const impressions = banner.impressionsCount ?? 0;
  const clicks = banner.clicksCount ?? 0;
  const ctr = calcCtr(impressions, clicks);
  const waClicks = banner.whatsappClicks ?? 0;
  const phClicks = banner.phoneClicks ?? 0;
  const mpClicks = banner.mapClicks ?? 0;
  const lnClicks = banner.linkClicks ?? 0;
  const totalActions = waClicks + phClicks + mpClicks + lnClicks;
  const postImp = banner.postContractImpressions ?? 0;
  const postClk = banner.postContractClicks ?? 0;
  const inContractImp = Math.max(0, impressions - postImp);
  const inContractClk = Math.max(0, clicks - postClk);
  const schedule = getBannerScheduleInfo(banner);
  const avgImpPerDay =
    schedule.elapsedDays && schedule.elapsedDays > 0
      ? (inContractImp / schedule.elapsedDays).toFixed(1)
      : "—";
  const avgClkPerDay =
    schedule.elapsedDays && schedule.elapsedDays > 0
      ? (inContractClk / schedule.elapsedDays).toFixed(1)
      : "—";

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <style>
    ${baseDocumentStyles(widthPx)}
    .meta-strip {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      border: 1px solid ${BRAND.border};
      background: ${BRAND.canvas};
      margin-bottom: 14px;
    }
    .ms-item { padding: 8px 10px; border-inline-start: 1px solid ${BRAND.border}; }
    .ms-item:first-child { border-inline-start: none; }
    .ms-k { font-size: 9px; color: ${BRAND.inkMuted}; font-weight: 600; }
    .ms-v { font-size: 10.8px; color: ${BRAND.indigo}; font-weight: 800; margin-top: 1px; }
    .ms-v.coral { color: ${BRAND.coralDark}; }
    .artwork-frame { border: 1px solid ${BRAND.borderStrong}; padding: 5px; background: ${BRAND.canvas}; margin-bottom: 14px; }
    .artwork-img { width: 100%; max-height: 220px; object-fit: cover; display: block; }
    .artwork-text { background: linear-gradient(135deg, ${c1} 0%, ${c2} 100%); color: #ffffff; padding: 24px 20px; }
    .artwork-text h3 { margin: 0 0 6px; font-size: 19px; font-weight: 800; }
    .artwork-text p { margin: 0; font-size: 12.5px; opacity: 0.94; line-height: 1.65; }
    .artwork-badge { display: inline-block; margin-bottom: 8px; font-size: 9.8px; font-weight: 700; padding: 2px 8px; border: 1px solid rgba(255,255,255,0.5); }
    .artwork-caption { font-size: 9px; color: ${BRAND.inkMuted}; text-align: center; padding-top: 4px; }
    .sec-title { font-size: 11.8px; font-weight: 800; color: ${BRAND.indigo}; margin: 14px 0 7px; padding-bottom: 4px; border-bottom: 1.5px solid ${BRAND.indigo}; display: flex; align-items: center; gap: 7px; }
    .sec-title::before { content: ""; width: 7px; height: 7px; background: ${BRAND.coral}; display: inline-block; }
    table.kv { width: 100%; border-collapse: collapse; border: 1px solid ${BRAND.border}; font-size: 10.6px; margin-bottom: 10px; }
    table.kv th { width: 28%; background: ${BRAND.soft}; color: ${BRAND.indigo}; font-weight: 700; text-align: right; padding: 8px 11px; border-bottom: 1px solid ${BRAND.border}; border-inline-start: 1px solid ${BRAND.border}; vertical-align: top; }
    table.kv td { background: ${BRAND.paper}; color: ${BRAND.ink}; font-weight: 600; padding: 8px 11px; border-bottom: 1px solid ${BRAND.border}; vertical-align: top; word-break: break-word; }
    table.kv tr:last-child th, table.kv tr:last-child td { border-bottom: none; }
    .detail-box { border: 1px solid ${BRAND.border}; border-right: 3px solid ${BRAND.coral}; background: ${BRAND.rowAlt}; padding: 11px 14px; font-size: 11px; line-height: 1.8; white-space: pre-wrap; color: ${BRAND.ink}; }
    .ltr { direction: ltr; unicode-bidi: embed; display: inline-block; }
  </style>
</head>
<body>
  <div id="pdf-root">
    <header class="letterhead">
      <div class="lh-brand">
        <img src="${logoUrl}" crossorigin="anonymous" alt="شعار إطعام" class="lh-logo" />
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
      <div class="ms-item"><div class="ms-k">حالة العقد</div><div class="ms-v ${schedule.state === "expired" ? "coral" : ""}">${escapeHtml(schedule.badgeText)}</div></div>
      <div class="ms-item"><div class="ms-k">مدة العقد</div><div class="ms-v">${schedule.contractDays !== null ? escapeHtml(formatArabicDays(schedule.contractDays)) : "مدة مفتوحة"}</div></div>
      <div class="ms-item"><div class="ms-k">نوع العرض</div><div class="ms-v">${banner.imageUrl ? "صورة" : `نصي — ${escapeHtml(THEME_LABELS[banner.colorTheme])}`}</div></div>
      <div class="ms-item"><div class="ms-k">فترة الحملة</div><div class="ms-v">${escapeHtml(formatCampaignPeriod(banner))}</div></div>
    </div>

    <h3 class="sec-title">ملخص أداء الحملة الإعلانية</h3>
    <div class="meta-strip">
      <div class="ms-item"><div class="ms-k">المشاهدات (Impressions)</div><div class="ms-v">${impressions.toLocaleString("en-US")}</div></div>
      <div class="ms-item"><div class="ms-k">النقرات (Clicks)</div><div class="ms-v coral">${clicks.toLocaleString("en-US")}</div></div>
      <div class="ms-item"><div class="ms-k">نسبة التفاعل (CTR)</div><div class="ms-v coral">${ctr}</div></div>
      <div class="ms-item"><div class="ms-k">إجمالي نقرات التواصل</div><div class="ms-v">${totalActions.toLocaleString("en-US")}</div></div>
    </div>
    <table class="kv">
      <tr>
        <th>تفصيل التفاعل مع الأزرار</th>
        <td>
          واتساب: <strong>${waClicks.toLocaleString("en-US")}</strong> &nbsp;·&nbsp;
          اتصال: <strong>${phClicks.toLocaleString("en-US")}</strong> &nbsp;·&nbsp;
          الخريطة: <strong>${mpClicks.toLocaleString("en-US")}</strong> &nbsp;·&nbsp;
          الرابط الخارجي: <strong>${lnClicks.toLocaleString("en-US")}</strong>
        </td>
      </tr>
      <tr>
        <th>أثناء مدة العقد / بعد الانتهاء</th>
        <td>
          أثناء العقد: <strong>${inContractImp.toLocaleString("en-US")} مشاهدة</strong> · <strong>${inContractClk.toLocaleString("en-US")} نقرة</strong>
          &nbsp;|&nbsp;
          بعد انتهاء العقد: <strong style="color:${postImp > 0 || postClk > 0 ? "#b91c1c" : BRAND.ink};">${postImp.toLocaleString("en-US")} مشاهدة · ${postClk.toLocaleString("en-US")} نقرة</strong>
        </td>
      </tr>
      <tr>
        <th>متوسط الأداء اليومي</th>
        <td>
          <strong>${avgImpPerDay}</strong> مشاهدة/يوم &nbsp;·&nbsp;
          <strong>${avgClkPerDay}</strong> نقرة/يوم
          ${schedule.elapsedDays !== null ? ` &nbsp;(خلال ${escapeHtml(formatArabicDays(schedule.elapsedDays))})` : ""}
        </td>
      </tr>
    </table>

    <div class="artwork-frame">
      ${
        banner.imageUrl
          ? `<img src="${escapeHtml(banner.imageUrl)}" crossorigin="anonymous" alt="${escapeHtml(displayTitle)}" class="artwork-img" />`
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
      <tr><th>اسم المعلن / الجهة</th><td>${escapeHtml(banner.advertiserName?.trim() || "—")}</td></tr>
      <tr><th>عنوان البنر</th><td>${escapeHtml(displayTitle)}</td></tr>
      ${banner.badge?.trim() ? `<tr><th>الشارة الظاهرة</th><td>${escapeHtml(banner.badge.trim())}</td></tr>` : ""}
      ${banner.body?.trim() ? `<tr><th>النص المختصر</th><td>${escapeHtml(banner.body.trim())}</td></tr>` : ""}
    </table>

    ${
      banner.details?.trim()
        ? `<h3 class="sec-title">تفاصيل الإعلان والعرض</h3>
           <div class="detail-box">${escapeHtml(banner.details.trim())}</div>`
        : ""
    }

    <h3 class="sec-title">الموقع وقنوات التواصل</h3>
    <table class="kv">
      <tr><th>وصف الموقع</th><td>${escapeHtml(banner.locationText?.trim() || "—")}</td></tr>
      <tr><th>الإحداثيات</th><td>${hasCoords ? `<span class="ltr">${banner.latitude!.toFixed(5)}, ${banner.longitude!.toFixed(5)}</span>` : "—"}</td></tr>
      <tr><th>رقم الواتساب</th><td>${banner.whatsapp?.trim() ? `<span class="ltr">${escapeHtml(banner.whatsapp.trim())}</span>` : "—"}</td></tr>
      <tr><th>رقم الاتصال المباشر</th><td>${banner.phone?.trim() ? `<span class="ltr">${escapeHtml(banner.phone.trim())}</span>` : "—"}</td></tr>
      <tr><th>الرابط الخارجي (${escapeHtml(banner.actionLabel?.trim() || "رابط")})</th><td>${safeLink ? `<span class="ltr" style="color:${BRAND.indigoAccent};">${escapeHtml(safeLink)}</span>` : "—"}</td></tr>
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

  const safeId = banner.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "banner";
  await renderHtmlToDirectPdf({
    html,
    orientation: "portrait",
    widthPx,
    filename: `etaam-ad-${safeId}-${dateStamp}.pdf`,
    refCode,
  });
}
