import { Timestamp } from "firebase-admin/firestore";

export interface BanCheckResult {
  banned: boolean;
  reason?: string;
}

function isDocBanned(data: Record<string, unknown> | undefined, nowMs: number): boolean {
  if (!data) return false;
  if (data.isBanned === true) return true;
  const bannedUntil = data.bannedUntil;
  if (bannedUntil instanceof Timestamp) {
    return bannedUntil.toMillis() > nowMs;
  }
  if (
    bannedUntil &&
    typeof (bannedUntil as { toMillis?: () => number }).toMillis === "function"
  ) {
    return (bannedUntil as { toMillis: () => number }).toMillis() > nowMs;
  }
  return false;
}

/**
 * Verifies user & optional device ban status and device ownership against Firestore.
 * Mirrors the exact ban semantics enforced in `firestore.rules`.
 */
export async function verifyUserAndDeviceStanding(
  db: FirebaseFirestore.Firestore,
  input: {
    uid: string;
    deviceId?: string | null;
    requireDeviceOwnership?: boolean;
    nowMs?: number;
  }
): Promise<{
  allowed: boolean;
  statusCode?: number;
  reason?: string;
  errorAr?: string;
}> {
  const nowMs = input.nowMs ?? Date.now();

  const userSnap = await db.collection("users").doc(input.uid).get();
  if (userSnap.exists && isDocBanned(userSnap.data(), nowMs)) {
    return {
      allowed: false,
      statusCode: 403,
      reason: "user_banned",
      errorAr: "تم حظر هذا الحساب ولا يمكنه تنفيذ هذه العملية.",
    };
  }

  const cleanDeviceId = input.deviceId?.trim() ?? "";
  if (cleanDeviceId) {
    const devSnap = await db.collection("devices").doc(cleanDeviceId).get();
    if (devSnap.exists) {
      const devData = devSnap.data();
      if (isDocBanned(devData, nowMs)) {
        return {
          allowed: false,
          statusCode: 403,
          reason: "device_banned",
          errorAr: "تم حظر هذا الجهاز ولا يمكنه تنفيذ هذه العملية.",
        };
      }
      if (input.requireDeviceOwnership && devData?.uid !== input.uid) {
        return {
          allowed: false,
          statusCode: 403,
          reason: "device_not_owned",
          errorAr: "لا تملك صلاحية الوصول لهذا الجهاز.",
        };
      }
    } else if (input.requireDeviceOwnership) {
      return {
        allowed: false,
        statusCode: 403,
        reason: "device_not_registered",
        errorAr: "معرّف الجهاز غير مسجل.",
      };
    }
  } else if (input.requireDeviceOwnership) {
    return {
      allowed: false,
      statusCode: 400,
      reason: "missing_device_id",
      errorAr: "معرّف الجهاز مطلوب لهذه العملية.",
    };
  }

  return { allowed: true };
}

/**
 * Verifies feature-access and support settings from `app_settings/global`
 * before issuing a presigned upload URL.
 */
export async function verifyMediaScopePolicy(
  db: FirebaseFirestore.Firestore,
  input: {
    scope: "food_image" | "support_attachment";
    isAnonymous: boolean;
    deviceId?: string | null;
  }
): Promise<{
  allowed: boolean;
  statusCode?: number;
  reason?: string;
  errorAr?: string;
}> {
  const settingsSnap = await db.collection("app_settings").doc("global").get();
  const settings = settingsSnap.exists ? settingsSnap.data() ?? {} : {};

  if (input.scope === "food_image") {
    const featureAccess = (settings.featureAccess ?? {}) as Record<string, unknown>;
    if (featureAccess.publishFood === true && input.isAnonymous) {
      return {
        allowed: false,
        statusCode: 403,
        reason: "account_required_for_publish",
        errorAr: "يتطلب نشر الطعام تسجيل الدخول بحساب مسجّل.",
      };
    }
    return { allowed: true };
  }

  // support_attachment
  const supportCfg = (settings.supportSettings ?? {}) as Record<string, unknown>;
  if (supportCfg.enabled === false) {
    return {
      allowed: false,
      statusCode: 403,
      reason: "support_disabled",
      errorAr: "خدمة الدعم الفني غير متاحة حالياً.",
    };
  }

  if (input.isAnonymous) {
    if (supportCfg.allowGuestMessages === false) {
      return {
        allowed: false,
        statusCode: 403,
        reason: "guest_support_disabled",
        errorAr: "يتطلب التواصل مع الدعم الفني تسجيل الدخول بحساب مسجّل.",
      };
    }
    const guestLimit =
      typeof supportCfg.guestMessageLimit === "number"
        ? supportCfg.guestMessageLimit
        : 5;
    if (guestLimit > 0 && input.deviceId) {
      const chatSnap = await db
        .collection("support_chats")
        .doc(input.deviceId)
        .get();
      const guestCount = Number(chatSnap.data()?.guestMessageCount ?? 0);
      if (guestCount >= guestLimit) {
        return {
          allowed: false,
          statusCode: 403,
          reason: "guest_support_limit_reached",
          errorAr: "بلغت الحد الأقصى لرسائل الزوار. يرجى تسجيل الدخول للمتابعة.",
        };
      }
    }
  }

  return { allowed: true };
}
