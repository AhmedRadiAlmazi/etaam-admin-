"use client";

import { useEffect, useState } from "react";
import { Loader2, ZoomIn } from "lucide-react";
import { resolveAdminPrivateMediaUrl } from "@/lib/utils/r2-browser-upload";

export function PrivateSupportImage({
  imageUrl,
  onPreview,
}: {
  imageUrl: string;
  onPreview: (resolvedUrl: string) => void;
}) {
  const isPrivateRef = imageUrl.startsWith("r2:private:");
  const [resolvedUrl, setResolvedUrl] = useState<string>(
    isPrivateRef ? "" : imageUrl
  );
  const [loading, setLoading] = useState<boolean>(isPrivateRef);
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    if (!isPrivateRef) {
      setResolvedUrl(imageUrl);
      setLoading(false);
      setFailed(false);
      return;
    }

    setLoading(true);
    setFailed(false);
    resolveAdminPrivateMediaUrl(imageUrl)
      .then((url) => {
        if (!active) return;
        setResolvedUrl(url);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [imageUrl, isPrivateRef]);

  if (loading) {
    return (
      <div className="h-36 w-48 rounded-xl bg-black/10 flex items-center justify-center gap-2 text-xs opacity-75">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>جاري تحميل المرفق...</span>
      </div>
    );
  }

  if (failed || !resolvedUrl) {
    return (
      <div className="rounded-xl border border-current/20 px-3 py-2 text-xs opacity-80">
        تعذر تحميل المرفق الخاص
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onPreview(resolvedUrl)}
      className="group relative block rounded-xl overflow-hidden focus:outline-none focus:ring-2 focus:ring-etaam-primary"
      title="اضغط لمعاينة الصورة بالحجم الكامل"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={resolvedUrl}
        alt="مرفق"
        className="max-h-56 rounded-xl object-cover border border-black/10 transition-transform duration-200 group-hover:scale-[1.02]"
      />
      <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
        <ZoomIn className="h-6 w-6 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow" />
      </span>
    </button>
  );
}
