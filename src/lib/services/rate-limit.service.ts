import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { logSecurityEvent } from "./security-monitor.service.ts";

export type RateLimitedOperation =
  | "create_food"
  | "upload_image"
  | "submit_report"
  | "search_requests"
  | "update_listing"
  | "auth_session"
  | "claim_history"
  | "banner_event";

export interface RateLimitRule {
  maxRequests: number;
  windowSeconds: number;
  /** Temporary block duration (seconds) applied when violations repeat. */
  blockDurationSeconds: number;
}

/**
 * Initial configurable limits (Spark-compatible; no paid Redis required).
 * Anonymous users receive stricter publishing and upload quotas.
 */
export const DEFAULT_RATE_LIMITS: Record<
  RateLimitedOperation,
  { authenticated: RateLimitRule; anonymous: RateLimitRule }
> = {
  create_food: {
    authenticated: { maxRequests: 5, windowSeconds: 3600, blockDurationSeconds: 1800 },
    anonymous: { maxRequests: 3, windowSeconds: 3600, blockDurationSeconds: 3600 },
  },
  upload_image: {
    authenticated: { maxRequests: 10, windowSeconds: 3600, blockDurationSeconds: 1800 },
    anonymous: { maxRequests: 5, windowSeconds: 3600, blockDurationSeconds: 3600 },
  },
  submit_report: {
    authenticated: { maxRequests: 5, windowSeconds: 3600, blockDurationSeconds: 1800 },
    anonymous: { maxRequests: 3, windowSeconds: 3600, blockDurationSeconds: 3600 },
  },
  search_requests: {
    authenticated: { maxRequests: 60, windowSeconds: 60, blockDurationSeconds: 300 },
    anonymous: { maxRequests: 60, windowSeconds: 60, blockDurationSeconds: 300 },
  },
  update_listing: {
    authenticated: { maxRequests: 20, windowSeconds: 3600, blockDurationSeconds: 900 },
    anonymous: { maxRequests: 10, windowSeconds: 3600, blockDurationSeconds: 1800 },
  },
  auth_session: {
    authenticated: { maxRequests: 10, windowSeconds: 900, blockDurationSeconds: 1800 },
    anonymous: { maxRequests: 10, windowSeconds: 900, blockDurationSeconds: 1800 },
  },
  claim_history: {
    authenticated: { maxRequests: 5, windowSeconds: 3600, blockDurationSeconds: 1800 },
    anonymous: { maxRequests: 1, windowSeconds: 3600, blockDurationSeconds: 3600 },
  },
  banner_event: {
    authenticated: { maxRequests: 120, windowSeconds: 60, blockDurationSeconds: 300 },
    anonymous: { maxRequests: 120, windowSeconds: 60, blockDurationSeconds: 300 },
  },
};

export interface RateLimitCheckInput {
  operation: RateLimitedOperation;
  /** Server-verified Firebase Auth UID (or hashed IP if unauthenticated). */
  subjectId: string;
  /** Secondary server-observed identifier (e.g. hashed IP) to prevent anonymous UID rotation bypass. */
  secondarySubjectId?: string | null;
  isAnonymous: boolean;
  now?: Date;
  ruleOverride?: Partial<RateLimitRule>;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  violations: number;
  blocked: boolean;
  reason?: string;
}

function toMillis(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Date) return val.getTime();
  if (typeof (val as { toMillis?: () => number }).toMillis === "function") {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function sanitizeDocKey(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
}

async function consumeSingleBucket(
  db: FirebaseFirestore.Firestore,
  bucketKey: string,
  rule: RateLimitRule,
  nowMs: number
): Promise<RateLimitDecision> {
  const docRef = db.collection("rate_limits").doc(bucketKey);

  let decision: RateLimitDecision = {
    allowed: true,
    limit: rule.maxRequests,
    remaining: rule.maxRequests,
    retryAfterSeconds: 0,
    violations: 0,
    blocked: false,
  };

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(docRef);
    const data = snap.exists ? snap.data() ?? {} : {};

    const blockedUntilMs = toMillis(data.blockedUntil);
    if (blockedUntilMs > nowMs) {
      const retryAfterSeconds = Math.max(1, Math.ceil((blockedUntilMs - nowMs) / 1000));
      decision = {
        allowed: false,
        limit: rule.maxRequests,
        remaining: 0,
        retryAfterSeconds,
        violations: Number(data.violations ?? 1),
        blocked: true,
        reason: "temporarily_blocked",
      };
      return;
    }

    const windowMs = rule.windowSeconds * 1000;
    const windowStartMs = toMillis(data.windowStart);
    const inSameWindow = windowStartMs > 0 && nowMs - windowStartMs < windowMs;
    const currentCount = inSameWindow ? Number(data.count ?? 0) : 0;
    const prevViolations = Number(data.violations ?? 0);

    if (currentCount >= rule.maxRequests) {
      const nextViolations = prevViolations + 1;
      const shouldTempBlock = nextViolations >= 2;
      const nextBlockedUntilMs = shouldTempBlock
        ? nowMs + rule.blockDurationSeconds * 1000
        : windowStartMs + windowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((nextBlockedUntilMs - nowMs) / 1000)
      );

      tx.set(
        docRef,
        {
          count: currentCount,
          windowStart: Timestamp.fromMillis(inSameWindow ? windowStartMs : nowMs),
          violations: nextViolations,
          ...(shouldTempBlock
            ? { blockedUntil: Timestamp.fromMillis(nextBlockedUntilMs) }
            : {}),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      decision = {
        allowed: false,
        limit: rule.maxRequests,
        remaining: 0,
        retryAfterSeconds,
        violations: nextViolations,
        blocked: shouldTempBlock,
        reason: shouldTempBlock ? "repeated_rate_limit_violation" : "rate_limit_exceeded",
      };
      return;
    }

    const nextCount = currentCount + 1;
    tx.set(
      docRef,
      {
        count: nextCount,
        windowStart: Timestamp.fromMillis(inSameWindow ? windowStartMs : nowMs),
        violations: inSameWindow ? prevViolations : 0,
        blockedUntil: null,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    decision = {
      allowed: true,
      limit: rule.maxRequests,
      remaining: Math.max(0, rule.maxRequests - nextCount),
      retryAfterSeconds: 0,
      violations: inSameWindow ? prevViolations : 0,
      blocked: false,
    };
  });

  return decision;
}

/**
 * Enforces server-side transactional rate limiting for an operation.
 *
 * Concurrency guarantee:
 * - Uses Firestore `runTransaction`, so simultaneous bursts cannot bypass
 *   `maxRequests`.
 * - For anonymous users, optionally also enforces a secondary server-observed
 *   bucket (e.g. hashed IP) to mitigate repeated anonymous account creation.
 */
export async function checkRateLimit(
  db: FirebaseFirestore.Firestore,
  input: RateLimitCheckInput
): Promise<RateLimitDecision> {
  const nowMs = (input.now ?? new Date()).getTime();
  const baseRule = input.isAnonymous
    ? DEFAULT_RATE_LIMITS[input.operation].anonymous
    : DEFAULT_RATE_LIMITS[input.operation].authenticated;

  const rule: RateLimitRule = {
    maxRequests: input.ruleOverride?.maxRequests ?? baseRule.maxRequests,
    windowSeconds: input.ruleOverride?.windowSeconds ?? baseRule.windowSeconds,
    blockDurationSeconds:
      input.ruleOverride?.blockDurationSeconds ?? baseRule.blockDurationSeconds,
  };

  const primaryKey = sanitizeDocKey(
    `${input.operation}_${input.isAnonymous ? "anon" : "auth"}_${input.subjectId}`
  );
  const primary = await consumeSingleBucket(db, primaryKey, rule, nowMs);

  if (!primary.allowed) {
    await logSecurityEvent(db, {
      eventType: input.isAnonymous ? "anonymous_abuse_blocked" : "rate_limit_exceeded",
      severity: primary.blocked ? "high" : "medium",
      uid: input.subjectId,
      isAnonymous: input.isAnonymous,
      operation: input.operation,
      reason: primary.reason ?? "rate_limit_exceeded",
      metadata: {
        limit: primary.limit,
        violations: primary.violations,
        retryAfterSeconds: primary.retryAfterSeconds,
      },
    });
    return primary;
  }

  // Secondary server-observed bucket for anonymous users to mitigate UID-rotation abuse
  if (input.isAnonymous && input.secondarySubjectId && input.secondarySubjectId !== "no_ip") {
    const secondaryRule: RateLimitRule = {
      maxRequests: Math.max(rule.maxRequests * 2, rule.maxRequests + 2),
      windowSeconds: rule.windowSeconds,
      blockDurationSeconds: rule.blockDurationSeconds,
    };
    const secondaryKey = sanitizeDocKey(
      `${input.operation}_ip_${input.secondarySubjectId}`
    );
    const secondary = await consumeSingleBucket(db, secondaryKey, secondaryRule, nowMs);
    if (!secondary.allowed) {
      await logSecurityEvent(db, {
        eventType: "anonymous_abuse_blocked",
        severity: "high",
        uid: input.subjectId,
        isAnonymous: true,
        operation: input.operation,
        reason: "anonymous_multi_account_rate_limit",
        metadata: {
          limit: secondary.limit,
          violations: secondary.violations,
          retryAfterSeconds: secondary.retryAfterSeconds,
        },
      });
      return secondary;
    }
  }

  return primary;
}
