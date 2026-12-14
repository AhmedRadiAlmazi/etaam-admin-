import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAppCheck } from "firebase-admin/app-check";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";

export const ADMIN_SESSION_COOKIE = "etaam_admin_session";
export const ADMIN_SESSION_MAX_AGE_MS = 5 * 24 * 60 * 60 * 1000; // 5 days

/**
 * Server-only Firebase Admin SDK initializer.
 * NEVER import this module inside Client Components.
 */
export function isFirebaseAdminConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_ADMIN_PROJECT_ID &&
      process.env.FIREBASE_ADMIN_CLIENT_EMAIL &&
      process.env.FIREBASE_ADMIN_PRIVATE_KEY
  );
}

function getAdminApp(): App | null {
  if (!isFirebaseAdminConfigured()) return null;
  if (getApps().length > 0) return getApps()[0];

  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY!.replace(/\\n/g, "\n");
  return initializeApp({
    credential: cert({
      projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
      clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
      privateKey,
    }),
  });
}

export function getAdminFirestore() {
  const app = getAdminApp();
  return app ? getFirestore(app) : null;
}

export function getAdminAuth() {
  const app = getAdminApp();
  return app ? getAuth(app) : null;
}

export function getAdminMessaging() {
  const app = getAdminApp();
  return app ? getMessaging(app) : null;
}

export function getAdminAppCheck() {
  const app = getAdminApp();
  return app ? getAppCheck(app) : null;
}

export type AppCheckEnforcementMode = "monitor" | "enforce";

export function getAppCheckEnforcementMode(): AppCheckEnforcementMode {
  return process.env.APP_CHECK_ENFORCEMENT?.trim().toLowerCase() === "enforce"
    ? "enforce"
    : "monitor";
}

export interface AppCheckVerificationResult {
  valid: boolean;
  enforced: boolean;
  allowed: boolean;
  reason?: string;
  appId?: string;
}

/**
 * Verifies the `X-Firebase-AppCheck` header using Firebase Admin App Check.
 * Defaults to `monitor` mode so legitimate traffic is never broken before
 * production attestation tokens are verified in Firebase Console.
 */
export async function verifyAppCheckHeader(
  headerValue: string | null,
  options?: { modeOverride?: AppCheckEnforcementMode }
): Promise<AppCheckVerificationResult> {
  const mode = options?.modeOverride ?? getAppCheckEnforcementMode();
  const enforced = mode === "enforce";
  const token = headerValue?.trim() ?? "";

  if (!token) {
    return {
      valid: false,
      enforced,
      allowed: !enforced,
      reason: "missing_app_check_token",
    };
  }

  const appCheck = getAdminAppCheck();
  if (!appCheck) {
    return {
      valid: false,
      enforced,
      allowed: !enforced,
      reason: "app_check_not_configured",
    };
  }

  try {
    const verified = await appCheck.verifyToken(token);
    return {
      valid: true,
      enforced,
      allowed: true,
      appId: verified.appId,
    };
  } catch {
    return {
      valid: false,
      enforced,
      allowed: !enforced,
      reason: "invalid_app_check_token",
    };
  }
}

export async function getActiveAdminRole(
  uid: string
): Promise<{ uid: string; role: string } | null> {
  const db = getAdminFirestore();
  if (!db) return null;

  const adminDoc = await db.collection("admin_users").doc(uid).get();
  if (!adminDoc.exists || adminDoc.data()?.isActive !== true) {
    return null;
  }
  return {
    uid,
    role: (adminDoc.data()?.role as string) || "moderator",
  };
}

/**
 * Verifies a Bearer ID token and confirms the caller is an active admin in `admin_users`.
 */
export async function verifyAdminRequest(authHeader: string | null): Promise<{
  uid: string;
  role: string;
} | null> {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const auth = getAdminAuth();
  if (!auth) return null;

  try {
    const token = authHeader.slice(7);
    const decoded = await auth.verifyIdToken(token, true);
    return await getActiveAdminRole(decoded.uid);
  } catch {
    return null;
  }
}

/**
 * Verifies the HttpOnly Firebase session cookie and confirms active admin status.
 */
export async function verifyAdminSessionCookie(
  sessionCookie: string | undefined
): Promise<{ uid: string; role: string } | null> {
  if (!sessionCookie) return null;
  const auth = getAdminAuth();
  if (!auth) return null;

  try {
    const decoded = await auth.verifySessionCookie(sessionCookie, true);
    return await getActiveAdminRole(decoded.uid);
  } catch {
    return null;
  }
}
