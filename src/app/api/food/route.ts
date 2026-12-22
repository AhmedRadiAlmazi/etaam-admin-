import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  getAdminFirestore,
  getAdminMessaging,
  verifyAdminRequest,
} from "@/lib/firebase/admin";
import { ADMIN_CACHE_TAGS } from "@/lib/services/admin-data.service";
import { logAdminAction } from "@/lib/services/audit-log.service";
import {
  DEFAULT_HEARTFELT_MESSAGES,
  type HeartfeltMessageKey,
  type HeartfeltMessageTemplate,
} from "@/types";

async function loadHeartfeltTemplate(
  db: FirebaseFirestore.Firestore,
  key: HeartfeltMessageKey
): Promise<HeartfeltMessageTemplate> {
  const fallback = DEFAULT_HEARTFELT_MESSAGES[key];
  try {
    const snap = await db.collection("app_settings").doc("global").get();
    const raw = (snap.data()?.heartfeltMessages as Record<string, unknown> | undefined)?.[
      key
    ] as Record<string, unknown> | undefined;
    if (raw && typeof raw === "object") {
      return {
        enabled: typeof raw.enabled === "boolean" ? raw.enabled : fallback.enabled,
        title:
          typeof raw.title === "string" && raw.title.trim()
            ? raw.title.trim()
            : fallback.title,
        body:
          typeof raw.body === "string" && raw.body.trim()
            ? raw.body.trim()
            : fallback.body,
      };
    }
  } catch {
    // Fall back to default template
  }
  return fallback;
}

const ALLOWED_STATUSES = [
  "pending_deposit",
  "available",
  "claimed",
  "cancelled",
  "withdrawn",
  "expired",
  "reported",
  "deleted",
];

const TERMINAL_STATUSES = new Set([
  "claimed",
  "cancelled",
  "withdrawn",
  "expired",
]);

export async function PATCH(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بهذه العملية" }, { status: 401 });
  }
  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: "Firebase Admin SDK غير مهيأ" }, { status: 503 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const id = typeof body.id === "string" ? body.id.trim() : "";
  const rawStatus = typeof body.status === "string" ? body.status.trim() : "";
  const editedTitle = typeof body.title === "string" ? body.title.trim() : undefined;
  const editedDescription =
    typeof body.description === "string" ? body.description.trim() : undefined;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";

  if (!id || id.includes("/")) {
    return NextResponse.json({ error: "معرف الإعلان غير صالح" }, { status: 400 });
  }
  if (rawStatus && !ALLOWED_STATUSES.includes(rawStatus)) {
    return NextResponse.json({ error: "الحالة المحددة غير صالحة" }, { status: 400 });
  }
  if (!rawStatus && editedTitle === undefined && editedDescription === undefined) {
    return NextResponse.json({ error: "لا توجد حقول للتعديل" }, { status: 400 });
  }

  const foodRef = db.collection("food_items").doc(id);
  const existingSnap = await foodRef.get();
  if (!existingSnap.exists) {
    return NextResponse.json({ error: "الإعلان غير موجود" }, { status: 404 });
  }

  const prevData = existingSnap.data() ?? {};
  const prevStatus = String(prevData.status ?? "");
  const status = rawStatus || prevStatus;
  const isStatusChange = Boolean(rawStatus) && rawStatus !== prevStatus;
  const isExceptionalStatusCorrection =
    isStatusChange &&
    (TERMINAL_STATUSES.has(prevStatus) ||
      (status === "claimed" || status === "cancelled" || status === "withdrawn"));

  if (isExceptionalStatusCorrection) {
    if (admin.role !== "super_admin") {
      return NextResponse.json(
        { error: "تصحيح الحالات الاستثنائية أو النهائية متاح للمدير العام (Super Admin) فقط." },
        { status: 403 }
      );
    }
    if (reason.length < 5) {
      return NextResponse.json(
        { error: "يجب إدخال سبب واضح (5 أحرف على الأقل) لتصحيح حالة الإعلان استثنائياً." },
        { status: 400 }
      );
    }
  }
  const title = editedTitle && editedTitle.length >= 2 ? editedTitle : String(prevData.title ?? id);
  const binId = typeof prevData.binId === "string" ? prevData.binId : "";
  const donorUid =
    typeof prevData.donorUid === "string" ? prevData.donorUid.trim() : "";

  const updates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (rawStatus) updates.status = status;
  if (editedTitle !== undefined && editedTitle.length >= 2) {
    updates.title = editedTitle;
  }
  if (editedDescription !== undefined) {
    updates.description = editedDescription;
  }

  await foodRef.update(updates);

  const isRestored =
    (prevStatus === "deleted" || prevStatus === "reported") &&
    (status === "available" || status === "pending_deposit");
  const isSoftDeletedViaPatch = prevStatus !== "deleted" && status === "deleted";

  // Keep bin counter accurate when restoring directly to available or soft-deleting
  if (isRestored && status === "available" && binId && !binId.includes("/")) {
    const binRef = db.collection("bins").doc(binId);
    await db
      .runTransaction(async (tx) => {
        const binSnap = await tx.get(binRef);
        if (!binSnap.exists) return;
        const current = Number(binSnap.data()?.availableFoodCount ?? 0);
        tx.update(binRef, {
          availableFoodCount: current + 1,
          updatedAt: FieldValue.serverTimestamp(),
        });
      })
      .catch(() => null);
  } else if (
    isSoftDeletedViaPatch &&
    prevStatus === "available" &&
    binId &&
    !binId.includes("/")
  ) {
    const binRef = db.collection("bins").doc(binId);
    await db
      .runTransaction(async (tx) => {
        const binSnap = await tx.get(binRef);
        if (!binSnap.exists) return;
        const current = Number(binSnap.data()?.availableFoodCount ?? 0);
        tx.update(binRef, {
          availableFoodCount: Math.max(0, current - 1),
          updatedAt: FieldValue.serverTimestamp(),
        });
      })
      .catch(() => null);
  }

  // Send targeted apology notification when a deleted/reported post is restored
  let apologySent = false;
  let pushSent = false;
  if (isRestored && donorUid && donorUid !== "local_preview_user") {
    const tpl = await loadHeartfeltTemplate(db, "onRestorePost");
    if (tpl.enabled) {
      const apologyTitle = tpl.title.replace(/\{title\}/g, title);
      const apologyBody = tpl.body.replace(/\{title\}/g, title);

      try {
        const notifRef = await db.collection("notifications").add({
          type: "restoration_apology",
          severity: "success",
          title: apologyTitle,
          body: apologyBody,
          foodItemId: id,
          binId: binId || null,
          targetGeohashPrefix: null,
          radiusKm: 0,
          recipientUid: donorUid,
          isRead: false,
          createdAt: FieldValue.serverTimestamp(),
          createdBy: admin.uid,
        });
        apologySent = true;

        const userSnap = await db.collection("users").doc(donorUid).get();
        const fcmToken = userSnap.data()?.fcmToken;
        const messaging = getAdminMessaging();

        if (typeof fcmToken === "string" && fcmToken.trim() && messaging) {
          await messaging.send({
            token: fcmToken.trim(),
            notification: {
              title: apologyTitle,
              body: apologyBody,
            },
            android: {
              priority: "high",
              notification: {
                channelId: "etaam_alerts",
                color: "#10B981",
                sound: "default",
                defaultVibrateTimings: true,
              },
            },
            apns: {
              payload: {
                aps: {
                  sound: "default",
                  badge: 1,
                },
              },
            },
            data: {
              type: "restoration_apology",
              severity: "success",
              title: apologyTitle,
              body: apologyBody,
              notificationId: notifRef.id,
            },
          });
          pushSent = true;
        }
      } catch (err) {
        console.warn("[api/food PATCH] Failed to send restoration apology:", err);
      }
    }
  } else if (
    isSoftDeletedViaPatch &&
    donorUid &&
    donorUid !== "local_preview_user"
  ) {
    const tpl = await loadHeartfeltTemplate(db, "onDeleteViolation");
    if (tpl.enabled) {
      const warnTitle = tpl.title.replace(/\{title\}/g, title);
      const warnBody = tpl.body.replace(/\{title\}/g, title);
      try {
        const notifRef = await db.collection("notifications").add({
          type: "violation_warning",
          severity: "danger",
          title: warnTitle,
          body: warnBody,
          foodItemId: id,
          binId: binId || null,
          targetGeohashPrefix: null,
          radiusKm: 0,
          recipientUid: donorUid,
          isRead: false,
          createdAt: FieldValue.serverTimestamp(),
          createdBy: admin.uid,
        });

        const userSnap = await db.collection("users").doc(donorUid).get();
        const fcmToken = userSnap.data()?.fcmToken;
        const messaging = getAdminMessaging();
        if (typeof fcmToken === "string" && fcmToken.trim() && messaging) {
          await messaging.send({
            token: fcmToken.trim(),
            notification: { title: warnTitle, body: warnBody },
            android: {
              priority: "high",
              notification: {
                channelId: "etaam_alerts",
                color: "#DC2626",
                sound: "default",
                defaultVibrateTimings: true,
              },
            },
            data: {
              type: "violation_warning",
              severity: "danger",
              title: warnTitle,
              body: warnBody,
              notificationId: notifRef.id,
            },
          });
          pushSent = true;
        }
      } catch (err) {
        console.warn("[api/food PATCH] Failed to send violation warning:", err);
      }
    }
  }

  await logAdminAction({
    admin,
    action: "update",
    resource: "food",
    resourceId: id,
    previousValue: { status: prevStatus },
    newValue: { status, ...(reason ? { reason } : {}) },
    summary: isRestored
      ? `استعادة المنشور (${title}) إلى ${status}${apologySent ? " مع إرسال إشعار اعتذار للناشر" : ""}`
      : isExceptionalStatusCorrection
        ? `تصحيح حالة استثنائي لإعلان الطعام (${title}) من ${prevStatus} إلى ${status} — السبب: ${reason}`
        : `تغيير حالة إعلان الطعام (${title}) إلى ${status}`,
  });

  revalidateTag(ADMIN_CACHE_TAGS.bins);
  return NextResponse.json({ ok: true, restored: isRestored, apologySent, pushSent });
}

export async function DELETE(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بهذه العملية" }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: "Firebase Admin SDK غير مهيأ" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim() ?? "";
  const permanent = searchParams.get("permanent") === "true";
  if (permanent && admin.role !== "super_admin") {
    return NextResponse.json(
      { error: "الحذف النهائي من الأرشيف متاح للمدير العام (Super Admin) فقط." },
      { status: 403 }
    );
  }
  if (!id || id.includes("/")) {
    return NextResponse.json({ error: "معرف الإعلان غير صالح" }, { status: 400 });
  }

  const foodRef = db.collection("food_items").doc(id);
  const snap = await foodRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: "الإعلان غير موجود" }, { status: 404 });
  }

  const data = snap.data() ?? {};
  const title = String(data.title ?? id);
  const binId = typeof data.binId === "string" ? data.binId : "";
  const donorUid = typeof data.donorUid === "string" ? data.donorUid.trim() : "";
  const wasAvailable = data.status === "available";
  const alreadyDeleted = data.status === "deleted";

  if (permanent) {
    await foodRef.delete();
  } else {
    await foodRef.update({
      status: "deleted",
      deletedAt: FieldValue.serverTimestamp(),
      deletedBy: admin.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  // Keep bin counter accurate even on Firebase Spark (free) plan without Cloud Functions
  if (wasAvailable && binId && !binId.includes("/")) {
    const binRef = db.collection("bins").doc(binId);
    await db
      .runTransaction(async (tx) => {
        const binSnap = await tx.get(binRef);
        if (!binSnap.exists) return;
        const current = Number(binSnap.data()?.availableFoodCount ?? 0);
        tx.update(binRef, {
          availableFoodCount: Math.max(0, current - 1),
          updatedAt: FieldValue.serverTimestamp(),
        });
      })
      .catch(() => null);
  }

  // Send targeted DANGER violation warning notification (in-app Firestore + direct FCM push)
  let warningSent = false;
  let pushSent = false;
  if (!permanent && !alreadyDeleted && donorUid && donorUid !== "local_preview_user") {
    const tpl = await loadHeartfeltTemplate(db, "onDeleteViolation");
    if (tpl.enabled) {
      const warnTitle = tpl.title.replace(/\{title\}/g, title);
      const warnBody = tpl.body.replace(/\{title\}/g, title);

      try {
        const notifRef = await db.collection("notifications").add({
          type: "violation_warning",
          severity: "danger",
          title: warnTitle,
          body: warnBody,
          foodItemId: id,
          binId: binId || null,
          targetGeohashPrefix: null,
          radiusKm: 0,
          recipientUid: donorUid,
          isRead: false,
          createdAt: FieldValue.serverTimestamp(),
          createdBy: admin.uid,
        });
        warningSent = true;

        const userSnap = await db.collection("users").doc(donorUid).get();
        const fcmToken = userSnap.data()?.fcmToken;
        const messaging = getAdminMessaging();

        if (typeof fcmToken === "string" && fcmToken.trim() && messaging) {
          await messaging.send({
            token: fcmToken.trim(),
            notification: {
              title: warnTitle,
              body: warnBody,
            },
            android: {
              priority: "high",
              notification: {
                channelId: "etaam_alerts",
                color: "#DC2626",
                sound: "default",
                defaultVibrateTimings: true,
              },
            },
            apns: {
              payload: {
                aps: {
                  sound: "default",
                  badge: 1,
                },
              },
            },
            data: {
              type: "violation_warning",
              severity: "danger",
              title: warnTitle,
              body: warnBody,
              notificationId: notifRef.id,
            },
          });
          pushSent = true;
        }
      } catch (err) {
        console.warn("[api/food DELETE] Failed to send publisher warning:", err);
      }
    }
  }

  await logAdminAction({
    admin,
    action: "delete",
    resource: "food",
    resourceId: id,
    summary: permanent
      ? `حذف نهائي لمنشور طعام من الأرشيف: ${title}`
      : `نقل منشور مخالف إلى المحذوفات: ${title}${warningSent ? " (تم إرسال تحذير خطر للناشر)" : ""}`,
  });

  revalidateTag(ADMIN_CACHE_TAGS.bins);
  return NextResponse.json({ ok: true, permanent, warningSent, pushSent });
}
