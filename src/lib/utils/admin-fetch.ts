import { getFirebaseClientAuth } from "@/lib/firebase/client";

/**
 * Authenticated fetch wrapper for Next.js Admin Route Handlers.
 * Automatically sends the signed-in admin's Firebase ID token as Bearer auth.
 */
export async function adminFetch<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const auth = getFirebaseClientAuth();
  const currentUser = auth?.currentUser;
  if (!currentUser) {
    throw new Error("يجب تسجيل الدخول كمدير أولاً من صفحة /login لإجراء التعديلات.");
  }

  const token = await currentUser.getIdToken();
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(payload.error || `فشل الطلب (${response.status})`);
  }
  return payload as T;
}
