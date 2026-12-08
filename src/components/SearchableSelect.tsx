"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";

export interface SearchableOption {
  value: string;
  label: string;
  keywords?: string;
  disabled?: boolean;
}

interface SearchableSelectProps {
  options: SearchableOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  size?: "sm" | "md";
  ariaLabel?: string;
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "اختر...",
  searchPlaceholder = "ابحث في الخيارات...",
  emptyText = "لا توجد نتائج مطابقة",
  disabled = false,
  className = "",
  size = "md",
  ariaLabel,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const text = `${opt.label} ${opt.value} ${opt.keywords ?? ""}`.toLowerCase();
      return text.includes(q);
    });
  }, [options, query]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const menuHeight = 280;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < menuHeight && rect.top > menuHeight;
      setCoords({
        top: openUp ? rect.top - 6 : rect.bottom + 6,
        left: rect.left,
        width: Math.max(rect.width, 200),
        openUp,
      });
    };

    updatePosition();
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  function handleSelect(opt: SearchableOption) {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    setQuery("");
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIndex((prev) =>
        filtered.length === 0 ? 0 : (prev + 1) % filtered.length
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((prev) =>
        filtered.length === 0
          ? 0
          : (prev - 1 + filtered.length) % filtered.length
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filtered[highlightIndex];
      if (target && !target.disabled) {
        handleSelect(target);
      }
    }
  }

  const triggerSizeClass =
    size === "sm"
      ? "px-2.5 py-1.5 text-xs rounded-lg min-h-[32px]"
      : "px-3.5 py-2.5 text-sm rounded-[0.9rem] min-h-[42px]";

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
          setQuery("");
        }}
        className={`w-full flex items-center justify-between gap-2 border border-etaam-border bg-etaam-surface text-etaam-ink text-right transition-all focus:outline-none focus:border-etaam-primary focus:ring-2 focus:ring-etaam-primary/20 disabled:opacity-50 disabled:cursor-not-allowed ${triggerSizeClass}`}
      >
        <span
          className={`truncate ${
            selectedOption ? "text-etaam-ink font-medium" : "text-etaam-ink-muted"
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-etaam-ink-muted transition-transform duration-150 ${
            open ? "rotate-180 text-etaam-primary" : ""
          }`}
        />
      </button>

      {open && coords && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              dir="rtl"
              style={{
                position: "fixed",
                top: coords.openUp ? undefined : coords.top,
                bottom: coords.openUp
                  ? window.innerHeight - coords.top
                  : undefined,
                left: Math.min(
                  Math.max(8, coords.left),
                  Math.max(8, window.innerWidth - coords.width - 8)
                ),
                width: Math.min(coords.width, window.innerWidth - 16),
                zIndex: 9999,
              }}
              className="rounded-2xl border border-etaam-border bg-etaam-surface shadow-etaam-lg overflow-hidden"
            >
              <div className="p-2 border-b border-etaam-border/70 bg-etaam-canvas/50">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-etaam-ink-muted absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={handleInputKeyDown}
                    placeholder={searchPlaceholder}
                    className="w-full rounded-xl border border-etaam-border bg-etaam-surface pr-8 pl-7 py-1.5 text-xs text-etaam-ink placeholder:text-etaam-ink-muted/70 focus:outline-none focus:border-etaam-primary"
                  />
                  {query ? (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label="مسح البحث"
                      className="absolute left-2 top-1/2 -translate-y-1/2 text-etaam-ink-muted hover:text-etaam-ink"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              <ul
                role="listbox"
                className="max-h-56 overflow-y-auto p-1.5 space-y-0.5"
              >
                {filtered.length === 0 ? (
                  <li className="px-3 py-4 text-center text-xs text-etaam-ink-muted">
                    {emptyText}
                  </li>
                ) : (
                  filtered.map((opt, idx) => {
                    const isSelected = opt.value === value;
                    const isHighlighted = idx === highlightIndex;
                    return (
                      <li key={`${opt.value}-${idx}`} role="option" aria-selected={isSelected}>
                        <button
                          type="button"
                          disabled={opt.disabled}
                          onMouseEnter={() => setHighlightIndex(idx)}
                          onClick={() => handleSelect(opt)}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs text-right transition-colors ${
                            isSelected
                              ? "bg-etaam-light text-etaam-primary font-bold"
                              : isHighlighted
                                ? "bg-etaam-soft text-etaam-ink"
                                : "text-etaam-ink hover:bg-etaam-soft/70"
                          } disabled:opacity-40 disabled:cursor-not-allowed`}
                        >
                          <span className="truncate">{opt.label}</span>
                          {isSelected ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-etaam-primary" />
                          ) : null}
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
