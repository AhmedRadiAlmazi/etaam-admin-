import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ADMIN_SESSION_COOKIE,
  isFirebaseAdminConfigured,
  verifyAdminSessionCookie,
} from "./admin";

/**
 * Server-side route guard for all protected admin pages.
 * Redirects unauthenticated or non-admin visitors to /login.
 *
 * Uses React `cache()` for per-request deduplication only (e.g. between
 * layout.tsx and page.tsx in the same HTTP request). Never caches across
 * requests so session revocation and admin role checks stay live.
 */
export const requireAdminSession = cache(
  async (): Promise<{
    uid: string;
    role: string;
  }> => {
    if (!isFirebaseAdminConfigured()) {
      redirect("/login?reason=not_configured");
    }

    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
    const admin = await verifyAdminSessionCookie(sessionCookie);

    if (!admin) {
      redirect("/login");
    }

    return admin;
  }
);
