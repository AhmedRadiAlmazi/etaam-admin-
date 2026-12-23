import React from "react";

export function EtaamLogo({
  size = 42,
  showWordmark = true,
  inverted = false,
  subtitle,
}: {
  size?: number;
  showWordmark?: boolean;
  inverted?: boolean;
  subtitle?: string;
}) {
  return (
    <div className="inline-flex items-center gap-3 select-none">
      <div
        className="relative shrink-0"
        style={{ width: size, height: size }}
      >
        <img
          src="/etaam-logo.svg?v=6"
          alt="شعار إطعام"
          width={size}
          height={size}
          style={{ width: size, height: size }}
          className={`relative rounded-full object-contain ${
            inverted
              ? "ring-1 ring-white/25"
              : "ring-1 ring-etaam-border-2"
          }`}
        />
      </div>

      {showWordmark ? (
        <div className="leading-snug">
          <div className="flex items-baseline gap-2">
            <span
              className={`font-display font-bold text-xl ${
                inverted ? "text-white" : "text-etaam-ink"
              }`}
            >
              إطعام
            </span>
            <bdi
              dir="ltr"
              className={`text-[11px] font-medium px-1.5 py-0.5 rounded-md ${
                inverted
                  ? "bg-white/15 text-amber-200"
                  : "bg-etaam-light text-etaam-accent-text"
              }`}
            >
              Et&apos;aam
            </bdi>
          </div>
          {subtitle ? (
            <p
              className={`text-[12px] mt-0.5 font-normal ${
                inverted ? "text-white/75" : "text-etaam-ink-muted"
              }`}
            >
              {subtitle}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
