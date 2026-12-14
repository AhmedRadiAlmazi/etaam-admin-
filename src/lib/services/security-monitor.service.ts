import crypto from "crypto";
import { FieldValue } from "firebase-admin/firestore";

export type SecurityEventType =
  | "app_check_failed"
  | "rate_limit_exceeded"
  | "anonymous_abuse_blocked"
  | "upload_rejected"
  | "unauthorized_access"
  | "suspicious_activity"
  | "security_config_changed";

export type SecurityEventSeverity = "low" | "medium" | "high" | "critical";

export interface SecurityEventInput {
  eventType: SecurityEventType;
  severity?: SecurityEventSeverity;
  uid?: string | null;
  isAnonymous?: boolean;
  operation: string;
  reason: string;
  /** Safe non-PII metadata (never pass passwords, tokens, or raw IP addresses). */
  metadata?: Record<string, string | number | boolean | null>;
}

const FORBIDDEN_META_KEYS = new Set([
  "password",
  "token",
  "idtoken",
  "authorization",
  "secret",
  "privatekey",
  "cookie",
  "email",
  "phone",
]);

/**
 * Produces a privacy-preserving salted hash of an IP or device identifier
 * for abuse correlation without storing raw PII.
 */
export function hashClientIdentifier(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return "unknown";
  const salt = process.env.CRON_SECRET || "etaam-abuse-salt-v1";
  return crypto
    .createHmac("sha256", salt)
    .update(cleaned)
    .digest("hex")
    .slice(0, 16);
}

/**
 * Extracts a privacy-hashed client IP from standard proxy headers.
 */
export function extractHashedIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const firstIp = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip")?.trim() || "";
  return firstIp ? hashClientIdentifier(firstIp) : "no_ip";
}

function sanitizeMetadata(
  meta?: Record<string, string | number | boolean | null>
): Record<string, string | number | boolean | null> {
  if (!meta) return {};
  const safe: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (FORBIDDEN_META_KEYS.has(k.toLowerCase())) continue;
    if (typeof v === "string") {
      safe[k] = v.slice(0, 200);
    } else if (typeof v === "number" || typeof v === "boolean" || v === null) {
      safe[k] = v;
    }
  }
  return safe;
}

/**
 * Records a sanitized security/abuse event in Firestore `security_events`.
 * Best-effort: never throws or disrupts primary request handling.
 */
export async function logSecurityEvent(
  db: FirebaseFirestore.Firestore | null,
  input: SecurityEventInput
): Promise<void> {
  if (!db) return;
  try {
    await db.collection("security_events").add({
      eventType: input.eventType,
      severity: input.severity ?? "medium",
      uid: input.uid ? input.uid.slice(0, 128) : null,
      isAnonymous: Boolean(input.isAnonymous),
      operation: input.operation.slice(0, 80),
      reason: input.reason.slice(0, 240),
      metadata: sanitizeMetadata(input.metadata),
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch {
    // Never fail caller if monitoring write fails
  }
}
