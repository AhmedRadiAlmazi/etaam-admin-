import type React from "react";

export function AdminPageFrame({
  title,
  subtitle,
  eyebrow,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="etaam-enter">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-6 mb-7 border-b border-etaam-border/75">
        <div className="min-w-0">
          {eyebrow ? (
            <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-etaam-primary bg-etaam-light px-2.5 py-1 rounded-full mb-2.5">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="font-display text-2xl sm:text-[30px] font-black text-etaam-ink tracking-tight leading-snug">
            {title}
          </h1>
          {subtitle ? (
            <p className="text-sm text-etaam-ink-muted mt-1.5 max-w-2xl leading-relaxed">
              {subtitle}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
        ) : null}
      </div>

      {children}
    </div>
  );
}
