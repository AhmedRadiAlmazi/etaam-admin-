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
 */
export async function requireAdminSession(): Promise<{
  uid: string;
  role: string;
}> {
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
