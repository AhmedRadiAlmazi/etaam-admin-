import type { BannerRecord } from "@/types";

export type BannerScheduleState =
  | "paused"
  | "scheduled"
  | "active"
  | "expiring_soon"
  | "expired"
  | "open";

export interface BannerScheduleInfo {
  state: BannerScheduleState;
  badgeText: string;
  shortStatus: string;
  daysUntilStart: number | null;
  daysRemaining: number | null;
  daysOverdue: number | null;
  contractDays: number | null;
  elapsedDays: number | null;
  /** True when today is strictly after endAt. */
  isPastEnd: boolean;
}

function parseDateOnlyUtc(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  return Date.UTC(y, m - 1, d);
}

function todayUtc(): number {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

function diffDays(fromUtc: number, toUtc: number): number {
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function formatArabicDays(count: number): string {
  const n = Math.abs(Math.round(count));
  if (n === 1) return "يوم واحد";
  if (n === 2) return "يومين";
  if (n >= 3 && n <= 10) return `${n} أيام`;
  return `${n} يوماً`;
}

export function getBannerScheduleInfo(banner: BannerRecord): BannerScheduleInfo {
  const today = todayUtc();
  const startMs = parseDateOnlyUtc(banner.startAt);
  const endMs = parseDateOnlyUtc(banner.endAt);

  const contractDays =
    startMs !== null && endMs !== null && endMs >= startMs
      ? diffDays(startMs, endMs) + 1
      : null;

  let elapsedDays: number | null = null;
  if (startMs !== null && today >= startMs) {
    const cap = endMs !== null && today > endMs ? endMs : today;
    elapsedDays = Math.max(1, diffDays(startMs, cap) + 1);
  }

  const isPastEnd = endMs !== null && today > endMs;

  if (!banner.isActive) {
    return {
      state: "paused",
      badgeText: isPastEnd
        ? `مخفي • انتهى منذ ${formatArabicDays(diffDays(endMs!, today))}`
        : "مخفي / متوقف",
      shortStatus: "مخفي",
      daysUntilStart: startMs !== null && today < startMs ? diffDays(today, startMs) : null,
      daysRemaining: endMs !== null && today <= endMs ? diffDays(today, endMs) : null,
      daysOverdue: isPastEnd ? diffDays(endMs!, today) : null,
      contractDays,
      elapsedDays,
      isPastEnd,
    };
  }

  if (startMs !== null && today < startMs) {
    const days = diffDays(today, startMs);
    return {
      state: "scheduled",
      badgeText: days === 1 ? "مجدول • يبدأ غداً" : `مجدول • يبدأ بعد ${formatArabicDays(days)}`,
      shortStatus: "مجدول",
      daysUntilStart: days,
      daysRemaining: contractDays,
      daysOverdue: null,
      contractDays,
      elapsedDays: 0,
      isPastEnd: false,
    };
  }

  if (endMs !== null && today > endMs) {
    const overdue = diffDays(endMs, today);
    return {
      state: "expired",
      badgeText:
        overdue === 1
          ? "منتهي • تجاوز بيوم واحد"
          : `منتهي • تجاوز بـ ${formatArabicDays(overdue)}`,
      shortStatus: "منتهي",
      daysUntilStart: null,
      daysRemaining: 0,
      daysOverdue: overdue,
      contractDays,
      elapsedDays,
      isPastEnd: true,
    };
  }

  if (endMs !== null && today <= endMs) {
    const remaining = diffDays(today, endMs);
    if (remaining === 0) {
      return {
        state: "expiring_soon",
        badgeText: "نشط • آخر يوم اليوم",
        shortStatus: "آخر يوم",
        daysUntilStart: null,
        daysRemaining: 0,
        daysOverdue: null,
        contractDays,
        elapsedDays,
        isPastEnd: false,
      };
    }
    return {
      state: remaining <= 3 ? "expiring_soon" : "active",
      badgeText:
        remaining === 1
          ? "نشط • متبقي يوم واحد"
          : `نشط • متبقي ${formatArabicDays(remaining)}`,
      shortStatus: "نشط",
      daysUntilStart: null,
      daysRemaining: remaining,
      daysOverdue: null,
      contractDays,
      elapsedDays,
      isPastEnd: false,
    };
  }

  return {
    state: "open",
    badgeText: "نشط • مدة مفتوحة",
    shortStatus: "نشط",
    daysUntilStart: null,
    daysRemaining: null,
    daysOverdue: null,
    contractDays: null,
    elapsedDays,
    isPastEnd: false,
  };
}
