import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
import { listSupportMessages } from "@/lib/services/admin-data.service";
import { logAdminAction } from "@/lib/services/audit-log.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ chatId: string }> }
) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json(
      { error: "غير مصرح لك بهذه العملية" },
      { status: 401 }
    );
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json(
      { error: "Firebase Admin SDK غير مهيأ" },
      { status: 503 }
    );
  }

  const { chatId: rawChatId } = await context.params;
  const chatId = decodeURIComponent(rawChatId || "").trim();
  if (!chatId) {
    return NextResponse.json({ error: "معرّف المحادثة غير صالح" }, { status: 400 });
  }

  const url = new URL(request.url);
  const markRead = url.searchParams.get("markRead") === "1";

  const [chatSnap, deviceSnap, messages] = await Promise.all([
    db.collection("support_chats").doc(chatId).get(),
    db.collection("devices").doc(chatId).get(),
    listSupportMessages(chatId, 200),
  ]);

  if (!chatSnap.exists) {
    return NextResponse.json({ error: "المحادثة غير موجودة" }, { status: 404 });
  }

  const chatData = chatSnap.data() ?? {};
  const deviceData = deviceSnap.exists ? deviceSnap.data() ?? {} : null;

  if (markRead && Number(chatData.unreadByAdmin ?? 0) > 0) {
    await chatSnap.ref.set(
      {
        unreadByAdmin: 0,
      },
      { merge: true }
    );
  }

  return NextResponse.json({
    chat: {
      id: chatSnap.id,
      deviceId: String(chatData.deviceId ?? chatSnap.id),
      userUid: String(chatData.userUid ?? deviceData?.uid ?? ""),
      userDisplayName: String(
        chatData.userDisplayName ?? deviceData?.donorDisplayName ?? ""
      ),
      userEmail: String(chatData.userEmail ?? deviceData?.email ?? ""),
      hasAccount: Boolean(chatData.hasAccount ?? deviceData?.hasAccount),
      platform: String(chatData.platform ?? deviceData?.platform ?? "android"),
      deviceModel: String(
        chatData.deviceModel ?? deviceData?.deviceModel ?? ""
      ),
      status: chatData.status === "resolved" ? "resolved" : "open",
      guestMessageCount: Number(chatData.guestMessageCount ?? 0),
      lastMessageText: String(chatData.lastMessageText ?? ""),
      lastMessageAt:
        chatData.lastMessageAt?.toDate?.()?.toISOString() ??
        chatData.updatedAt?.toDate?.()?.toISOString() ??
        "",
      lastMessageSender:
        chatData.lastMessageSender === "admin" ||
        chatData.lastMessageSender === "system"
          ? chatData.lastMessageSender
          : "user",
      unreadByAdmin: markRead ? 0 : Number(chatData.unreadByAdmin ?? 0),
      unreadByUser: Number(chatData.unreadByUser ?? 0),
      createdAt: chatData.createdAt?.toDate?.()?.toISOString() ?? "",
      updatedAt: chatData.updatedAt?.toDate?.()?.toISOString() ?? "",
    },
    device: deviceData
      ? {
          isBanned: Boolean(deviceData.isBanned),
          bannedUntil:
            deviceData.bannedUntil?.toDate?.()?.toISOString() ?? null,
          banReason: String(deviceData.banReason ?? ""),
          publishedCount: Number(deviceData.publishedCount ?? 0),
          claimedCount: Number(deviceData.claimedCount ?? 0),
        }
      : null,
    messages,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ chatId: string }> }
) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json(
      { error: "غير مصرح لك بهذه العملية" },
      { status: 401 }
    );
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json(
      { error: "Firebase Admin SDK غير مهيأ" },
      { status: 503 }
    );
  }

  const { chatId: rawChatId } = await context.params;
  const chatId = decodeURIComponent(rawChatId || "").trim();
  if (!chatId) {
    return NextResponse.json({ error: "معرّف المحادثة غير صالح" }, { status: 400 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const updates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
  };
  const summaryParts: string[] = [];

  const chatRef = db.collection("support_chats").doc(chatId);

  if (body.status === "open" || body.status === "resolved") {
    updates.status = body.status;
    if (body.status === "resolved") {
      updates.userClearedBefore = FieldValue.serverTimestamp();
      updates.unreadByUser = 0;
      updates.unreadByAdmin = 0;
    }
    summaryParts.push(
      `الحالة: ${body.status === "resolved" ? "مكتملة" : "مفتوحة"}`
    );
  }

  if (body.markRead === true) {
    updates.unreadByAdmin = 0;
  }

  if (body.resetGuestCount === true) {
    updates.guestMessageCount = 0;
    summaryParts.push("تصفير عدّاد رسائل الزائر");
  }

  const batch = db.batch();
  batch.set(chatRef, updates, { merge: true });

  if (body.status === "resolved") {
    const dividerRef = chatRef.collection("messages").doc();
    batch.set(dividerRef, {
      senderRole: "system",
      senderUid: admin.uid,
      senderName: "النظام",
      text: "تم إغلاق المحادثة كمكتملة — الرسائل التالية تمثّل محادثة جديدة",
      imageUrl: "",
      createdAt: FieldValue.serverTimestamp(),
    });
  }

  await batch.commit();

  if (summaryParts.length > 0) {
    await logAdminAction({
      admin,
      action: "update",
      resource: "support",
      resourceId: chatId,
      summary: `تحديث محادثة الدعم (${chatId}): ${summaryParts.join("، ")}`,
    });
  }

  return NextResponse.json({ ok: true });
}
