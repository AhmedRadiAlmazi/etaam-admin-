import { NextResponse } from "next/server";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import {
  getAdminAuth,
  getAdminFirestore,
  getAdminMessaging,
  verifyAppCheckHeader,
} from "@/lib/firebase/admin";
import { runExpirationSweep } from "@/lib/services/expiration.service";
import { buildClaimedOwnerNotification } from "@/lib/services/listing-relationship.service";
import { deliverNotificationReliably } from "@/lib/services/notification-delivery.service";
import { checkRateLimit } from "@/lib/services/rate-limit.service";
import {
  extractHashedIp,
  logSecurityEvent,
} from "@/lib/services/security-monitor.service";
import {
  DEFAULT_SYSTEM_EXPIRY_MINUTES,
  resolveExpirationPolicy,
} from "@/lib/utils/expiration-policy";

type FoodEventType = "deposited" | "claimed" | "withdrawn";

function toDateSafe(value: unknown): Date {
  if (value && typeof (value as { toDate?: () => Date }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate();
  }
  if (value instanceof Date) return value;
  return new Date();
}

/**
 * Spark-friendly handler called by the mobile app right after `confirmDeposit`
 * or `confirmClaim`.
 *
 * Guarantees:
 * - Atomic bin counter increment/decrement inside the SAME Firestore transaction
 *   as `binCountSynced`, preventing counter drift on partial failures.
 * - Authoritatively resolves `expiresAt` from actual availability (`depositedAt`)
 *   using the 3-tier policy (`custom > enabled category > system default`).
 * - Sends nearby FCM push ONLY AFTER the transaction succeeds, with deterministic
 *   deduplication and `background_jobs` failure tracking/retries.
 * - Triggers a lease-guarded opportunistic expiration sweep so due items expire
 *   promptly without relying exclusively on a daily cron.
 */
export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json(
      { error: "مطلوب رمز مصادقة Firebase صالح." },
      { status: 401 }
    );
  }

  const adminAuth = getAdminAuth();
  const db = getAdminFirestore();
  if (!adminAuth || !db) {
    return NextResponse.json(
      { error: "Firebase Admin غير مهيأ على الخادم." },
      { status: 503 }
    );
  }

  const hashedIp = extractHashedIp(request);
  const appCheck = await verifyAppCheckHeader(
    request.headers.get("x-firebase-appcheck")
  );
  if (!appCheck.valid) {
    await logSecurityEvent(db, {
      eventType: "app_check_failed",
      severity: appCheck.enforced ? "high" : "low",
      operation: "mobile_food_event",
      reason: appCheck.reason ?? "invalid_app_check_token",
      metadata: { enforced: appCheck.enforced, ipHash: hashedIp },
    });
    if (!appCheck.allowed) {
      return NextResponse.json(
        { error: "فشل التحقق من أصالة التطبيق (App Check)." },
        { status: 403 }
      );
    }
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(authHeader.slice(7).trim());
  } catch {
    return NextResponse.json(
      { error: "رمز المصادقة غير صالح أو منتهي الصلاحية." },
      { status: 401 }
    );
  }

  const isAnonymous = decoded.firebase?.sign_in_provider === "anonymous";
  const rate = await checkRateLimit(db, {
    operation: "update_listing",
    subjectId: decoded.uid,
    secondarySubjectId: hashedIp,
    isAnonymous,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "تم تجاوز الحد المسموح لتحديث الوجبات. يرجى المحاولة لاحقاً.",
        retryAfterSeconds: rate.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const foodItemId =
    typeof body?.foodItemId === "string" ? body.foodItemId.trim() : "";
  const event = body?.event as FoodEventType | undefined;

  if (
    !foodItemId ||
    foodItemId.includes("/") ||
    (event !== "deposited" && event !== "claimed" && event !== "withdrawn")
  ) {
    return NextResponse.json({ error: "بيانات الطلب غير صالحة." }, { status: 400 });
  }

  const messaging = getAdminMessaging();
  const foodRef = db.collection("food_items").doc(foodItemId);

  if (event === "deposited") {
    const settingsSnap = await db.collection("app_settings").doc("global").get();
    const settingsData = settingsSnap.data() ?? {};
    const rawRadius = settingsData.searchRadiusKm;
    const radiusKm =
      typeof rawRadius === "number" && Number.isFinite(rawRadius) && rawRadius > 0
        ? rawRadius
        : 5;
    const systemDefaultMinutes =
      typeof settingsData.defaultFoodExpiryMinutes === "number" &&
      Number.isFinite(settingsData.defaultFoodExpiryMinutes)
        ? settingsData.defaultFoodExpiryMinutes
        : DEFAULT_SYSTEM_EXPIRY_MINUTES;

    // Pre-read food item to fetch category policy outside transaction if present
    const initialSnap = await foodRef.get();
    const initialCategoryId =
      typeof initialSnap.data()?.categoryId === "string"
        ? (initialSnap.data()?.categoryId as string).trim()
        : "";
    const catSnap =
      initialCategoryId && !initialCategoryId.includes("/")
        ? await db.collection("food_categories").doc(initialCategoryId).get()
        : null;
    const catData = catSnap?.exists ? catSnap.data() : undefined;

    let binId = "";
    let shouldIncrement = false;
    let foodData: FirebaseFirestore.DocumentData | null = null;

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(foodRef);
      if (!snap.exists) return;
      const data = snap.data() ?? {};
      if (data.status !== "available" || data.donorUid !== decoded.uid) {
        return;
      }

      foodData = data;
      binId = typeof data.binId === "string" ? data.binId.trim() : "";

      const needsSync = data.binCountSynced !== "available";
      let binRef: FirebaseFirestore.DocumentReference | null = null;
      let currentCount = 0;

      if (needsSync && binId && !binId.includes("/")) {
        binRef = db.collection("bins").doc(binId);
        const binSnap = await tx.get(binRef);
        if (binSnap.exists) {
          currentCount = Number(binSnap.data()?.availableFoodCount ?? 0);
        } else {
          binRef = null;
        }
      }

      // Authoritatively anchor expiresAt to actual depositedAt / publishedAt
      const baseTime = toDateSafe(data.depositedAt ?? data.publishedAt ?? data.createdAt);
      const resolved = resolveExpirationPolicy({
        baseTime,
        customExpiryMinutes:
          typeof data.customExpiryMinutes === "number" ? data.customExpiryMinutes : null,
        categoryDefaultMinutes:
          typeof catData?.defaultExpiryMinutes === "number"
            ? catData.defaultExpiryMinutes
            : null,
        categoryPolicyEnabled: catData ? catData.expiryPolicyEnabled !== false : false,
        systemDefaultMinutes,
      });

      const foodUpdates: Record<string, unknown> = {
        appliedExpiryMinutes: resolved.durationMinutes,
        expiryPolicySource: resolved.source,
        expiresAt: Timestamp.fromDate(resolved.expiresAt),
        updatedAt: FieldValue.serverTimestamp(),
      };

      if (needsSync) {
        shouldIncrement = true;
        foodUpdates.binCountSynced = "available";
      }

      tx.update(foodRef, foodUpdates);

      if (needsSync && binRef) {
        tx.update(binRef, {
          availableFoodCount: Math.max(0, currentCount) + 1,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    });

    if (!foodData) {
      return NextResponse.json(
        { error: "الوجبة غير موجودة أو غير مصرح بتحديثها." },
        { status: 404 }
      );
    }

    // Send notification ONLY AFTER the transaction has committed, with deduplication & retry logging
    const data = foodData as Record<string, unknown>;
    const geohash = typeof data.geohash === "string" ? data.geohash : "";
    const geohash5 = geohash.slice(0, 5);
    const title = "طعام جديد متاح بالقرب منك";
    const bodyText = `${data.title ?? "وجبة"} متاحة الآن في ${
      data.binName ?? "حاوية قريبة"
    }`;

    // Collect FCM tokens of nearby users EXCEPT the publisher so they never
    // receive a "new food nearby" notification for their own meal.
    const nearbyTokens: string[] = [];
    if (geohash5) {
      const nearbyUsersSnap = await db
        .collection("users")
        .where("lastKnownGeohash5", "==", geohash5)
        .limit(500)
        .get()
        .catch(() => null);

      if (nearbyUsersSnap) {
        const seen = new Set<string>();
        for (const doc of nearbyUsersSnap.docs) {
          if (doc.id === decoded.uid) continue;
          const u = doc.data() ?? {};
          if (u.notificationsEnabled === false) continue;
          const tok = typeof u.fcmToken === "string" ? u.fcmToken.trim() : "";
          if (tok && !seen.has(tok)) {
            seen.add(tok);
            nearbyTokens.push(tok);
          }
        }
      }
    }

    const delivery = await deliverNotificationReliably(db, messaging, {
      dedupeKey: `food_available_${foodItemId}`,
      notificationType: "new_food_nearby",
      title,
      body: bodyText,
      foodItemId,
      binId: binId || null,
      targetGeohashPrefix: geohash5 || null,
      radiusKm,
      recipientUid: null,
      fcmTokens: nearbyTokens.length > 0 ? nearbyTokens : null,
    });

    // Opportunistic lease-guarded expiration sweep (non-fatal)
    await runExpirationSweep(db, { messaging, respectLease: true }).catch(() => null);

    return NextResponse.json({
      ok: true,
      binIncremented: shouldIncrement,
      createdNotification: delivery.createdNotification,
      pushSent: delivery.pushSent,
      notificationJobId: delivery.jobId,
    });
  }

  if (event === "withdrawn") {
    // Atomic food sync + bin decrement inside ONE transaction when owner safely withdraws
    let shouldDecrement = false;
    let found = false;

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(foodRef);
      if (!snap.exists) return;
      const data = snap.data() ?? {};
      if (data.status !== "withdrawn" || data.donorUid !== decoded.uid) {
        return;
      }
      found = true;
      const binId = typeof data.binId === "string" ? data.binId.trim() : "";

      if (data.binCountSynced !== "withdrawn") {
        let binRef: FirebaseFirestore.DocumentReference | null = null;
        let currentCount = 0;

        if (binId && !binId.includes("/")) {
          binRef = db.collection("bins").doc(binId);
          const binSnap = await tx.get(binRef);
          if (binSnap.exists) {
            currentCount = Number(binSnap.data()?.availableFoodCount ?? 0);
          } else {
            binRef = null;
          }
        }

        shouldDecrement = true;
        tx.update(foodRef, {
          binCountSynced: "withdrawn",
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.set(
          db.collection("food_items_private").doc(foodItemId),
          {
            donorUid: decoded.uid,
            withdrawnByUid: decoded.uid,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        if (binRef) {
          tx.update(binRef, {
            availableFoodCount: Math.max(0, currentCount - 1),
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      }
    });

    if (!found) {
      return NextResponse.json(
        { error: "الوجبة غير موجودة أو غير مسحوبة من صاحب الإعلان." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      binDecremented: shouldDecrement,
    });
  }

  // event === "claimed" — atomic food sync + bin decrement inside ONE transaction
  let shouldDecrement = false;
  let found = false;
  let claimedFoodData: FirebaseFirestore.DocumentData | null = null;

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(foodRef);
    if (!snap.exists) return;
    const data = snap.data() ?? {};
    if (data.status !== "claimed" || data.claimedByUid !== decoded.uid) {
      return;
    }
    found = true;
    claimedFoodData = data;
    const binId = typeof data.binId === "string" ? data.binId.trim() : "";

    if (data.binCountSynced !== "claimed") {
      let binRef: FirebaseFirestore.DocumentReference | null = null;
      let currentCount = 0;

      if (binId && !binId.includes("/")) {
        binRef = db.collection("bins").doc(binId);
        const binSnap = await tx.get(binRef);
        if (binSnap.exists) {
          currentCount = Number(binSnap.data()?.availableFoodCount ?? 0);
        } else {
          binRef = null;
        }
      }

      shouldDecrement = true;
      tx.update(foodRef, {
        binCountSynced: "claimed",
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.set(
        db.collection("food_items_private").doc(foodItemId),
        {
          donorUid: typeof data.donorUid === "string" ? data.donorUid : "",
          claimedByUid: decoded.uid,
          claimedAt: data.claimedAt ?? FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      if (binRef) {
        tx.update(binRef, {
          availableFoodCount: Math.max(0, currentCount - 1),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    }
  });

  if (!found || !claimedFoodData) {
    return NextResponse.json(
      { error: "الوجبة غير موجودة أو غير مستلمة من هذا المستخدم." },
      { status: 404 }
    );
  }

  // Send privacy-safe idempotent notification ONLY to the owner AFTER transaction commits
  const claimedData = claimedFoodData as Record<string, unknown>;
  const donorUid =
    typeof claimedData.donorUid === "string" ? claimedData.donorUid.trim() : "";
  let createdNotification = false;
  let pushSent = false;

  if (donorUid && donorUid !== decoded.uid) {
    const ownerSnap = await db.collection("users").doc(donorUid).get().catch(() => null);
    const ownerData = ownerSnap?.data() ?? {};
    const ownerFcmToken =
      typeof ownerData.fcmToken === "string" ? ownerData.fcmToken.trim() : "";
    const ownerNotificationsEnabled = ownerData.notificationsEnabled !== false;

    const notif = buildClaimedOwnerNotification({
      foodItemId,
      donorUid,
      foodTitle: typeof claimedData.title === "string" ? claimedData.title : null,
      binId: typeof claimedData.binId === "string" ? claimedData.binId : null,
    });

    const delivery = await deliverNotificationReliably(db, messaging, {
      dedupeKey: notif.dedupeKey,
      notificationType: notif.notificationType,
      title: notif.title,
      body: notif.body,
      foodItemId: notif.foodItemId,
      binId: notif.binId,
      recipientUid: notif.recipientUid,
      fcmToken: ownerNotificationsEnabled && ownerFcmToken ? ownerFcmToken : null,
      data: {
        type: notif.notificationType,
        foodItemId: notif.foodItemId,
        ...(notif.binId ? { binId: notif.binId } : {}),
      },
    });
    createdNotification = delivery.createdNotification;
    pushSent = delivery.pushSent;
  }

  // Opportunistic lease-guarded expiration sweep (non-fatal)
  await runExpirationSweep(db, { messaging, respectLease: true }).catch(() => null);

  return NextResponse.json({
    ok: true,
    binDecremented: shouldDecrement,
    createdNotification,
    pushSent,
  });
}
