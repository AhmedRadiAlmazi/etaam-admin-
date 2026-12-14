import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  getAdminFirestore,
  getAdminMessaging,
  verifyAdminRequest,
} from "@/lib/firebase/admin";

export async function POST(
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
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const imageUrl =
    typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";

  if (!text && !imageUrl) {
    return NextResponse.json(
      { error: "يرجى كتابة نص الرد أو إرفاق صورة" },
      { status: 400 }
    );
  }

  if (text.length > 2000) {
    return NextResponse.json(
      { error: "الرسالة طويلة جداً (الحد الأقصى 2000 حرف)" },
      { status: 400 }
    );
  }

  const chatRef = db.collection("support_chats").doc(chatId);
  const chatSnap = await chatRef.get();
  if (!chatSnap.exists) {
    return NextResponse.json({ error: "المحادثة غير موجودة" }, { status: 404 });
  }

  const chatData = chatSnap.data() ?? {};
  const adminSnap = await db.collection("admin_users").doc(admin.uid).get();
  const adminDoc = adminSnap.data();
  const adminName =
    (typeof adminDoc?.displayName === "string" && adminDoc.displayName.trim()) ||
    (typeof adminDoc?.email === "string" && adminDoc.email.trim()) ||
    "فريق إطعام";
  const previewText = text || "📷 صورة مرفقة";

  const msgRef = chatRef.collection("messages").doc();
  const batch = db.batch();

  batch.set(msgRef, {
    senderRole: "admin",
    senderUid: admin.uid,
    senderName: adminName,
    text,
    imageUrl,
    createdAt: FieldValue.serverTimestamp(),
  });

  batch.set(
    chatRef,
    {
      lastMessageText: previewText.slice(0, 160),
      lastMessageAt: FieldValue.serverTimestamp(),
      lastMessageSender: "admin",
      unreadByAdmin: 0,
      unreadByUser: FieldValue.increment(1),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  await batch.commit();

  // Send direct FCM push notification to the user's device
  let pushSent = false;
  try {
    const messaging = getAdminMessaging();
    if (messaging) {
      const userUid = String(chatData.userUid ?? "");
      let fcmToken = "";

      if (userUid) {
        const userSnap = await db.collection("users").doc(userUid).get();
        const uToken = userSnap.data()?.fcmToken;
        if (typeof uToken === "string" && uToken.trim()) {
          fcmToken = uToken.trim();
        }
      }

      if (!fcmToken) {
        const devSnap = await db.collection("devices").doc(chatId).get();
        const dToken = devSnap.data()?.fcmToken;
        if (typeof dToken === "string" && dToken.trim()) {
          fcmToken = dToken.trim();
        }
      }

      if (fcmToken) {
        const notifTitle = "💬 رد جديد من خدمة عملاء إطعام";
        const notifBody =
          previewText.length > 140
            ? `${previewText.slice(0, 140)}...`
            : previewText;

        await messaging.send({
          token: fcmToken,
          notification: {
            title: notifTitle,
            body: notifBody,
          },
          android: {
            priority: "high",
            notification: {
              channelId: "etaam_alerts",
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
            type: "support_reply",
            chatId,
            title: notifTitle,
            body: notifBody,
          },
        });
        pushSent = true;
      }
    }
  } catch (err) {
    console.warn("Support reply FCM push failed:", err);
  }

  return NextResponse.json({
    ok: true,
    pushSent,
    message: {
      id: msgRef.id,
      chatId,
      senderRole: "admin",
      senderUid: admin.uid,
      senderName: adminName,
      text,
      imageUrl,
      createdAt: new Date().toISOString(),
    },
  });
}
