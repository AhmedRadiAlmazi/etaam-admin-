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
    <div className="group inline-flex items-center gap-3 select-none">
      <div
        className="relative shrink-0 transition-transform duration-300 ease-out group-hover:scale-105 group-hover:-rotate-2"
        style={{ width: size, height: size }}
      >
        <div
          className={`absolute inset-0 rounded-full blur-md transition-opacity duration-300 ${
            inverted
              ? "bg-orange-400/40 opacity-75 group-hover:opacity-100"
              : "bg-etaam-primary/35 opacity-45 group-hover:opacity-90"
          }`}
        />
        <img
          src="/etaam-logo.svg?v=6"
          alt="شعار إطعام"
          width={size}
          height={size}
          style={{ width: size, height: size }}
          className={`relative rounded-full object-contain shadow-md ${
            inverted
              ? "ring-1 ring-white/30"
              : "ring-1 ring-etaam-indigo/20 dark:ring-white/20"
          }`}
        />
      </div>

      {showWordmark ? (
        <div className="leading-tight">
          <div className="flex items-baseline gap-2">
            <span
              className={`font-display font-black text-xl tracking-tight ${
                inverted ? "text-white" : "text-etaam-ink"
              }`}
            >
              إطعام
            </span>
            <span
              className={`text-[10px] font-extrabold tracking-[0.14em] uppercase px-1.5 py-0.5 rounded-md ${
                inverted
                  ? "bg-white/15 text-amber-200"
                  : "bg-etaam-light text-etaam-primary"
              }`}
            >
              Et&apos;aam
            </span>
          </div>
          {subtitle ? (
            <p
              className={`text-[11.5px] mt-0.5 font-medium ${
                inverted ? "text-indigo-100/80" : "text-etaam-ink-muted"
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
