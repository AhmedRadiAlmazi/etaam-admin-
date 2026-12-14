import { NextResponse } from "next/server";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";

export async function GET(request: Request) {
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

  const [
    unreadSupportAgg,
    openReportsAgg,
    foodTotalAgg,
    ratingsTotalAgg,
    devicesTotalAgg,
    binsTotalAgg,
    partnersTotalAgg,
    notificationsTotalAgg,
    auditTotalAgg,
  ] = await Promise.all([
    db.collection("support_chats").where("unreadByAdmin", ">", 0).count().get(),
    db.collection("reports").where("status", "==", "open").count().get(),
    db.collection("food_items").count().get(),
    db.collection("food_ratings").count().get(),
    db.collection("devices").count().get(),
    db.collection("bins").count().get(),
    db.collection("partners").count().get(),
    db.collection("notifications").count().get(),
    db.collection("audit_logs").count().get(),
  ]);

  return NextResponse.json({
    // Persistent actionable counts (stay red until read/resolved)
    persistent: {
      "/support": unreadSupportAgg.data().count,
      "/reports": openReportsAgg.data().count,
    },
    // Activity totals (show red badge whenever count increases until admin opens the page)
    totals: {
      "/food": foodTotalAgg.data().count,
      "/ratings": ratingsTotalAgg.data().count,
      "/users": devicesTotalAgg.data().count,
      "/bins": binsTotalAgg.data().count,
      "/partners": partnersTotalAgg.data().count,
      "/notifications": notificationsTotalAgg.data().count,
      "/audit": auditTotalAgg.data().count,
    },
  });
}
