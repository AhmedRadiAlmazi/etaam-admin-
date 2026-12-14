export type ExpiryPolicySource = "custom" | "category" | "system_default";

export const DEFAULT_SYSTEM_EXPIRY_MINUTES = 240; // 4 hours safe default
export const MIN_EXPIRY_MINUTES = 15;
export const MAX_EXPIRY_MINUTES = 7 * 24 * 60; // 7 days upper safety cap

export interface ResolveExpiryInput {
  /** Actual availability or publication timestamp (depositedAt ?? publishedAt). */
  baseTime: Date;
  /** Optional individual listing override in minutes. */
  customExpiryMinutes?: number | null;
  /** Category default duration in minutes. */
  categoryDefaultMinutes?: number | null;
  /** Whether the category's expiration policy is enabled (defaults to true). */
  categoryPolicyEnabled?: boolean | null;
  /** System-wide fallback configured in app_settings/global. */
  systemDefaultMinutes?: number | null;
}

export interface ResolvedExpiryPolicy {
  durationMinutes: number;
  source: ExpiryPolicySource;
  expiresAt: Date;
}

export function isValidExpiryMinutes(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= MIN_EXPIRY_MINUTES &&
    value <= MAX_EXPIRY_MINUTES
  );
}

export function normalizeExpiryMinutes(
  value: unknown,
  fallback = DEFAULT_SYSTEM_EXPIRY_MINUTES
): number {
  const num = Number(value);
  if (Number.isFinite(num) && num >= MIN_EXPIRY_MINUTES && num <= MAX_EXPIRY_MINUTES) {
    return Math.round(num);
  }
  return fallback;
}

/**
 * Splits total minutes into whole hours and remaining minutes for UI inputs.
 */
export function splitHoursMinutes(totalMinutes: number): {
  hours: number;
  minutes: number;
} {
  const safe = Math.max(0, Math.round(totalMinutes));
  return {
    hours: Math.floor(safe / 60),
    minutes: safe % 60,
  };
}

/**
 * Combines hours + minutes into total minutes.
 */
export function combineHoursMinutes(hours: number, minutes: number): number {
  const h = Number.isFinite(hours) ? Math.max(0, Math.floor(hours)) : 0;
  const m = Number.isFinite(minutes) ? Math.max(0, Math.floor(minutes)) : 0;
  return h * 60 + m;
}

/**
 * Formats a duration in minutes into a clear Arabic human-readable string.
 */
export function formatDurationAr(totalMinutes: number): string {
  const { hours, minutes } = splitHoursMinutes(totalMinutes);
  if (hours > 0 && minutes > 0) {
    return `${hours} ساعة و ${minutes} دقيقة`;
  }
  if (hours > 0) {
    return hours === 1 ? "ساعة واحدة" : hours === 2 ? "ساعتان" : `${hours} ساعات`;
  }
  return `${minutes} دقيقة`;
}

/**
 * Formats remaining time until `expiresAt` relative to `now`.
 */
export function formatRemainingTimeAr(
  expiresAtIso: string | Date,
  now: Date = new Date()
): { label: string; isExpired: boolean; isExpiringSoon: boolean; remainingMs: number } {
  const target = expiresAtIso instanceof Date ? expiresAtIso : new Date(expiresAtIso);
  if (!Number.isFinite(target.getTime())) {
    return {
      label: "غير محدد",
      isExpired: false,
      isExpiringSoon: false,
      remainingMs: 0,
    };
  }
  const remainingMs = target.getTime() - now.getTime();
  if (remainingMs <= 0) {
    return {
      label: "انتهت الصلاحية",
      isExpired: true,
      isExpiringSoon: false,
      remainingMs: 0,
    };
  }

  const totalMinutes = Math.ceil(remainingMs / 60_000);
  const isExpiringSoon = totalMinutes <= 60;
  if (totalMinutes >= 24 * 60) {
    const days = Math.floor(totalMinutes / (24 * 60));
    const remHours = Math.floor((totalMinutes % (24 * 60)) / 60);
    return {
      label: remHours > 0 ? `متبقي ${days} يوم و ${remHours} س` : `متبقي ${days} يوم`,
      isExpired: false,
      isExpiringSoon: false,
      remainingMs,
    };
  }
  if (totalMinutes >= 60) {
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return {
      label: m > 0 ? `متبقي ${h} س و ${m} د` : `متبقي ${h} ساعة`,
      isExpired: false,
      isExpiringSoon,
      remainingMs,
    };
  }
  return {
    label: `متبقي ${totalMinutes} دقيقة`,
    isExpired: false,
    isExpiringSoon: true,
    remainingMs,
  };
}

/**
 * Centralized 3-tier expiration policy resolver:
 * 1. Individual food listing custom duration (if set and valid).
 * 2. Food category policy duration (if enabled and valid).
 * 3. Administrator-configured safe system default (fallback 240 min = 4 hours).
 *
 * Always calculates `expiresAt` from the actual publication/availability timestamp.
 */
export function resolveExpirationPolicy(
  input: ResolveExpiryInput
): ResolvedExpiryPolicy {
  const baseMs = input.baseTime.getTime();
  const safeBaseMs = Number.isFinite(baseMs) ? baseMs : Date.now();

  let durationMinutes: number;
  let source: ExpiryPolicySource;

  if (isValidExpiryMinutes(input.customExpiryMinutes)) {
    durationMinutes = Math.round(input.customExpiryMinutes);
    source = "custom";
  } else if (
    input.categoryPolicyEnabled !== false &&
    isValidExpiryMinutes(input.categoryDefaultMinutes)
  ) {
    durationMinutes = Math.round(input.categoryDefaultMinutes);
    source = "category";
  } else {
    durationMinutes = normalizeExpiryMinutes(
      input.systemDefaultMinutes,
      DEFAULT_SYSTEM_EXPIRY_MINUTES
    );
    source = "system_default";
  }

  return {
    durationMinutes,
    source,
    expiresAt: new Date(safeBaseMs + durationMinutes * 60_000),
  };
}
