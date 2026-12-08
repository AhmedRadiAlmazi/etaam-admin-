import type React from "react";

export function AdminPageFrame({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="etaam-enter">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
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
          <div className="flex items-center gap-2.5 shrink-0">{actions}</div>
        ) : null}
      </div>

      {children}
    </div>
  );
}
