import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getToken,
  initializeAppCheck,
  ReCaptchaV3Provider,
  type AppCheck,
} from "firebase/app-check";
import { getAuth, type Auth } from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

let cachedAppCheck: AppCheck | null = null;

export function isFirebaseClientConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.appId);
}

export function getFirebaseClientApp(): FirebaseApp | null {
  if (!isFirebaseClientConfigured()) return null;
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  ensureWebAppCheck(app);
  return app;
}

/**
 * Initializes Firebase Web App Check (reCAPTCHA v3) on the browser client.
 * - Uses `NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY` when configured.
 * - Only allows debug tokens outside production (`NODE_ENV !== "production"`).
 * - Never throws if site key is not yet configured in local development.
 */
function ensureWebAppCheck(app: FirebaseApp): AppCheck | null {
  if (typeof window === "undefined") return null;
  if (cachedAppCheck) return cachedAppCheck;

  const siteKey = process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY?.trim();
  if (!siteKey) return null;

  try {
    if (process.env.NODE_ENV !== "production") {
      const debugToken = process.env.NEXT_PUBLIC_APP_CHECK_DEBUG_TOKEN?.trim();
      if (debugToken) {
        (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN =
          debugToken === "true" ? true : debugToken;
      }
    }

    cachedAppCheck = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
    return cachedAppCheck;
  } catch {
    return null;
  }
}

export async function getClientAppCheckToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const app = getFirebaseClientApp();
  if (!app) return null;
  const appCheck = ensureWebAppCheck(app);
  if (!appCheck) return null;

  try {
    const result = await getToken(appCheck, false);
    return result.token || null;
  } catch {
    return null;
  }
}

export function getFirebaseClientAuth(): Auth | null {
  const app = getFirebaseClientApp();
  return app ? getAuth(app) : null;
}
