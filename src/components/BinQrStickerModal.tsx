"use client";

import { useMemo } from "react";
import { Download, Printer, ShieldAlert, Snowflake, X } from "lucide-react";
import { generateQrSvg } from "@/lib/utils/qr-svg";
import type { BinRecord } from "@/types";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function BinQrStickerModal({
  bin,
  onClose,
}: {
  bin: BinRecord;
  onClose: () => void;
}) {
  const qrPayload = `https://etaam.org/bin/${bin.id}`;
  const qrSvg = useMemo(
    () => generateQrSvg(qrPayload, { size: 220, fg: "#0F172A", bg: "#FFFFFF" }),
    [qrPayload]
  );

  const locationLabel = [bin.neighborhood, bin.city].filter(Boolean).join(" — ");

  function handleDownloadSvg() {
    const blob = new Blob([qrSvg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `etaam-qr-${bin.id}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handlePrintSticker() {
    const win = window.open("", "_blank", "width=760,height=920");
    if (!win) return;

    const safeName = escapeHtml(bin.name);
    const safeLoc = escapeHtml(locationLabel || bin.address || "حاوية إطعام المجتمعية");
    const safeId = escapeHtml(bin.id);
    const coolingText = bin.hasCooling
      ? "❄️ حاوية مبردة (4°C) — مناسبة للأطعمة المطبوخة والألبان"
      : "📦 حاوية عادية — مناسبة للمخبوزات والتمور والأطعمة الجافة فقط";

    win.document.write(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>ملصق QR — ${safeName}</title>
  <style>
    @page { size: A5 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: "Segoe UI", Tahoma, Arial, sans-serif;
      background: #f8fafc;
      color: #0f172a;
      display: flex;
      justify-content: center;
    }
    .sticker {
      width: 100%;
      max-width: 480px;
      background: #ffffff;
      border: 3px solid #156343;
      border-radius: 24px;
      overflow: hidden;
    }
    .header {
      background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 60%, #ea580c 100%);
      color: #ffffff;
      padding: 22px 24px;
      text-align: center;
    }
    .brand { font-size: 28px; font-weight: 900; margin: 0; }
    .tagline { font-size: 13px; opacity: 0.9; margin: 6px 0 0; }
    .body { padding: 22px 24px; text-align: center; }
    .bin-name { font-size: 22px; font-weight: 800; margin: 0 0 6px; color: #0f172a; }
    .bin-loc { font-size: 14px; color: #475569; margin: 0 0 12px; }
    .cooling-badge {
      display: inline-block;
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      background: ${bin.hasCooling ? "#e0f2fe" : "#fef3c7"};
      color: ${bin.hasCooling ? "#0369a1" : "#92400e"};
      margin-bottom: 18px;
    }
    .qr-frame {
      display: inline-flex;
      padding: 14px;
      border: 2px dashed #cbd5e1;
      border-radius: 20px;
      background: #ffffff;
      margin-bottom: 10px;
    }
    .scan-hint { font-size: 13px; font-weight: 700; color: #156343; margin: 6px 0 18px; }
    .guidelines {
      text-align: right;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 14px 16px;
      font-size: 12px;
      line-height: 1.8;
    }
    .guidelines h4 { margin: 0 0 6px; font-size: 13px; color: #0f172a; }
    .guidelines ul { margin: 0; padding-right: 18px; }
    .footer {
      border-top: 1px solid #e2e8f0;
      padding: 10px 20px;
      font-size: 11px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sticker { border-width: 2px; }
    }
  </style>
</head>
<body>
  <div class="sticker">
    <div class="header">
      <h1 class="brand">إطعام • Et'aam</h1>
      <p class="tagline">نشارك الفائض بكرامة — للجميع مجاناً وبدون حجز</p>
    </div>
    <div class="body">
      <h2 class="bin-name">${safeName}</h2>
      <p class="bin-loc">${safeLoc}</p>
      <div class="cooling-badge">${coolingText}</div>
      <div>
        <div class="qr-frame">${qrSvg}</div>
      </div>
      <p class="scan-hint">امسح الرمز لإيداع طعام فائض أو استعراض الوجبات المتاحة</p>
      <div class="guidelines">
        <h4>إرشادات السلامة الغذائية:</h4>
        <ul>
          <li>تأكد من نظافة العبوة وإغلاقها بإحكام قبل الإيداع.</li>
          <li>لا تودع الأطعمة المطبوخة أو الألبان إلا في الحاويات المبردة.</li>
          <li>يُرجى التحقق من وقت التحضير وصلاحية الطعام قبل الاستلام.</li>
          <li>تُغلق الحاوية جيداً بعد الاستخدام للحفاظ على جودة النعمة.</li>
        </ul>
      </div>
    </div>
    <div class="footer">
      <span>معرّف الحاوية: ${safeId}</span>
      <span>etaam.org</span>
    </div>
  </div>
  <script>
    window.onload = function() { window.print(); };
  </script>
</body>
</html>`);
    win.document.close();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-etaam-ink/50 backdrop-blur-[2px] p-4 overflow-y-auto">
      <div className="etaam-card w-full max-w-md p-6 space-y-5 my-auto">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base text-etaam-ink">
              ملصق QR القابل للطباعة
            </h3>
            <p className="text-xs text-etaam-ink-muted mt-0.5">
              جاهز للطباعة واللصق المباشر على واجهة الحاوية
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-etaam-ink-muted hover:bg-etaam-soft"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Sticker Preview */}
        <div className="rounded-2xl border-2 border-etaam-primary/40 overflow-hidden bg-white text-slate-900 shadow-sm">
          <div className="etaam-brand-surface text-white px-5 py-4 text-center">
            <p className="font-display text-xl font-black">إطعام • Et&apos;aam</p>
            <p className="text-[11px] text-indigo-100/90 mt-0.5">
              نشارك الفائض بكرامة — متاح للجميع مجاناً
            </p>
          </div>

          <div className="p-5 text-center space-y-3">
            <div>
              <p className="font-bold text-lg text-slate-900">{bin.name}</p>
              {locationLabel ? (
                <p className="text-xs text-slate-500 mt-0.5">{locationLabel}</p>
              ) : null}
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200">
              {bin.hasCooling ? (
                <>
                  <Snowflake className="h-3.5 w-3.5" />
                  <span>حاوية مبردة 4°C</span>
                </>
              ) : (
                <span>📦 حاوية عادية (مخبوزات وجاف)</span>
              )}
            </div>

            <div className="flex justify-center">
              <div
                className="p-3 rounded-2xl border-2 border-dashed border-slate-200 bg-white inline-block"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            </div>

            <p className="text-[11px] font-mono text-slate-400 break-all">
              {qrPayload}
            </p>

            <div className="text-right rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-700 space-y-1">
              <p className="font-bold flex items-center gap-1 text-slate-900">
                <ShieldAlert className="h-3.5 w-3.5 text-orange-600" />
                <span>إرشادات السلامة الغذائية:</span>
              </p>
              <p>• تغليف الطعام جيداً والتأكد من صلاحيته قبل الإيداع.</p>
              <p>• الأطعمة المطبوخة والألبان تُوضع في الحاويات المبردة فقط.</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="etaam-btn-secondary text-xs"
          >
            <Download className="h-4 w-4" />
            <span>تحميل QR (SVG)</span>
          </button>
          <button
            type="button"
            onClick={handlePrintSticker}
            className="etaam-btn-primary text-xs"
          >
            <Printer className="h-4 w-4" />
            <span>طباعة الملصق (PDF)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
