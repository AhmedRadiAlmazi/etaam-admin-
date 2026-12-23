import { FieldValue, Timestamp } from "firebase-admin/firestore";
import type { Messaging } from "firebase-admin/messaging";

export interface NotificationDeliveryPayload {
  /** Deterministic deduplication key (e.g. `food_available_${foodItemId}`). */
  dedupeKey: string;
  notificationType:
    | "new_food_nearby"
    | "food_claimed"
    | "food_expiring"
    | "system"
    | "violation_warning"
    | "restoration_apology";
  title: string;
  body: string;
  foodItemId?: string | null;
  binId?: string | null;
  recipientUid?: string | null;
  targetGeohashPrefix?: string | null;
  radiusKm?: number;
  /** Either `topic` (e.g. `geo_xxxxx`), `token` (single FCM token), or `tokens` (multicast excluding specific users). */
  fcmTopic?: string | null;
  fcmToken?: string | null;
  fcmTokens?: string[] | null;
  data?: Record<string, string>;
}

export interface NotificationDeliveryResult {
  createdNotification: boolean;
  pushSent: boolean;
  jobId: string;
  error?: string;
}

const MAX_RETRY_ATTEMPTS = 5;

function computeNextRetryAt(attempts: number, nowMs: number): Timestamp {
  // Exponential backoff: 2m, 5m, 15m, 30m, 60m
  const backoffMinutes = [2, 5, 15, 30, 60];
  const delayMin =
    backoffMinutes[Math.min(Math.max(0, attempts - 1), backoffMinutes.length - 1)];
  return Timestamp.fromMillis(nowMs + delayMin * 60_000);
}

/**
 * Delivers an in-app Firestore notification + FCM push idempotently AFTER a
 * primary business transaction has already succeeded.
 *
 * - Uses deterministic document IDs (`dedupeKey`) to prevent duplicate records.
 * - Tracks push delivery in `background_jobs/{dedupeKey}` so failed FCM sends
 *   are observable and automatically/manually retryable without duplicating
 *   already-succeeded pushes.
 */
export async function deliverNotificationReliably(
  db: FirebaseFirestore.Firestore,
  messaging: (Pick<Messaging, "send"> & Partial<Pick<Messaging, "sendEachForMulticast">>) | null,
  payload: NotificationDeliveryPayload
): Promise<NotificationDeliveryResult> {
  const jobId = `notif_${payload.dedupeKey}`;
  const notifRef = db.collection("notifications").doc(payload.dedupeKey);
  const jobRef = db.collection("background_jobs").doc(jobId);

  // 1. Check if this notification job already succeeded (strict deduplication)
  const existingJob = await jobRef.get();
  if (existingJob.exists && existingJob.data()?.status === "succeeded") {
    return {
      createdNotification: false,
      pushSent: false,
      jobId,
    };
  }

  // 2. Idempotently create the Firestore notification record
  let createdNotification = false;
  try {
    await notifRef.create({
      type: payload.notificationType,
      title: payload.title,
      body: payload.body,
      foodItemId: payload.foodItemId ?? null,
      binId: payload.binId ?? null,
      targetGeohashPrefix: payload.targetGeohashPrefix ?? null,
      radiusKm: payload.radiusKm ?? 5,
      recipientUid: payload.recipientUid ?? null,
      isRead: false,
      isActive: true,
      createdAt: FieldValue.serverTimestamp(),
    });
    createdNotification = true;
  } catch (err: unknown) {
    const code = (err as { code?: number | string })?.code;
    if (code !== 6 && code !== "already-exists") {
      throw err;
    }
  }

  // 3. Send FCM push if a topic, token, or multicast token list was provided
  const uniqueTokens = Array.from(
    new Set(
      (payload.fcmTokens ?? [])
        .map((t) => (typeof t === "string" ? t.trim() : ""))
        .filter((t) => t.length > 0)
    )
  );
  const hasPushTarget = Boolean(
    payload.fcmTopic || payload.fcmToken || uniqueTokens.length > 0
  );
  if (!hasPushTarget) {
    await jobRef.set(
      {
        type: "notification",
        dedupeKey: payload.dedupeKey,
        status: "succeeded",
        attempts: (Number(existingJob.data()?.attempts ?? 0) || 0) + 1,
        maxAttempts: MAX_RETRY_ATTEMPTS,
        lastError: "",
        foodItemId: payload.foodItemId ?? null,
        binId: payload.binId ?? null,
        summary: `إشعار داخل التطبيق: ${payload.title}`,
        payload: { ...payload },
        nextRetryAt: null,
        ...(existingJob.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    return { createdNotification, pushSent: false, jobId };
  }

  const prevAttempts = Number(existingJob.data()?.attempts ?? 0) || 0;
  const nextAttempts = prevAttempts + 1;

  if (!messaging) {
    const errorMsg = "Firebase Messaging غير مهيأ على الخادم.";
    await jobRef.set(
      {
        type: "notification",
        dedupeKey: payload.dedupeKey,
        status: "failed",
        attempts: nextAttempts,
        maxAttempts: MAX_RETRY_ATTEMPTS,
        lastError: errorMsg,
        foodItemId: payload.foodItemId ?? null,
        binId: payload.binId ?? null,
        summary: `فشل إرسال إشعار: ${payload.title}`,
        payload: { ...payload },
        nextRetryAt:
          nextAttempts < MAX_RETRY_ATTEMPTS
            ? computeNextRetryAt(nextAttempts, Date.now())
            : null,
        ...(existingJob.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    return { createdNotification, pushSent: false, jobId, error: errorMsg };
  }

  try {
    const baseMessage = {
      notification: {
        title: payload.title,
        body: payload.body,
      },
      android: {
        priority: "high" as const,
        notification: {
          channelId: "etaam_alerts",
          sound: "default",
          defaultVibrateTimings: true,
        },
      },
      data: {
        type: payload.notificationType,
        ...(payload.foodItemId ? { foodItemId: payload.foodItemId } : {}),
        ...(payload.binId ? { binId: payload.binId } : {}),
        ...(payload.data ?? {}),
      },
    };

    if (payload.fcmTopic) {
      await messaging.send({
        topic: payload.fcmTopic,
        ...baseMessage,
      });
    } else if (uniqueTokens.length > 0) {
      const BATCH_SIZE = 500;
      if (typeof messaging.sendEachForMulticast === "function") {
        for (let i = 0; i < uniqueTokens.length; i += BATCH_SIZE) {
          await messaging.sendEachForMulticast({
            tokens: uniqueTokens.slice(i, i + BATCH_SIZE),
            ...baseMessage,
          });
        }
      } else {
        await Promise.allSettled(
          uniqueTokens.map((token) =>
            messaging.send({
              token,
              ...baseMessage,
            })
          )
        );
      }
    } else if (payload.fcmToken) {
      await messaging.send({
        token: payload.fcmToken,
        ...baseMessage,
      });
    }

    await jobRef.set(
      {
        type: "notification",
        dedupeKey: payload.dedupeKey,
        status: "succeeded",
        attempts: nextAttempts,
        maxAttempts: MAX_RETRY_ATTEMPTS,
        lastError: "",
        foodItemId: payload.foodItemId ?? null,
        binId: payload.binId ?? null,
        summary: `تم إرسال الإشعار: ${payload.title}`,
        payload: { ...payload },
        nextRetryAt: null,
        ...(existingJob.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return { createdNotification, pushSent: true, jobId };
  } catch (err: unknown) {
    const errorMsg =
      err instanceof Error ? err.message : String(err ?? "Unknown FCM error");

    await jobRef.set(
      {
        type: "notification",
        dedupeKey: payload.dedupeKey,
        status: "failed",
        attempts: nextAttempts,
        maxAttempts: MAX_RETRY_ATTEMPTS,
        lastError: errorMsg.slice(0, 500),
        foodItemId: payload.foodItemId ?? null,
        binId: payload.binId ?? null,
        summary: `فشل إرسال الإشعار: ${payload.title}`,
        payload: { ...payload },
        nextRetryAt:
          nextAttempts < MAX_RETRY_ATTEMPTS
            ? computeNextRetryAt(nextAttempts, Date.now())
            : null,
        ...(existingJob.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return {
      createdNotification,
      pushSent: false,
      jobId,
      error: errorMsg,
    };
  }
}

/**
 * Retries a single failed `notification` job from `background_jobs`.
 */
export async function retryNotificationJob(
  db: FirebaseFirestore.Firestore,
  messaging: Pick<Messaging, "send"> | null,
  jobId: string
): Promise<NotificationDeliveryResult | null> {
  const snap = await db.collection("background_jobs").doc(jobId).get();
  if (!snap.exists) return null;

  const data = snap.data() ?? {};
  if (data.type !== "notification" || data.status === "succeeded") {
    return {
      createdNotification: false,
      pushSent: false,
      jobId,
    };
  }

  const rawPayload = data.payload as NotificationDeliveryPayload | undefined;
  if (!rawPayload || !rawPayload.dedupeKey || !rawPayload.title) {
    return null;
  }

  return deliverNotificationReliably(db, messaging, rawPayload);
}
