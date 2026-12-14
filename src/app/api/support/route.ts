import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/firebase/admin";
import { listSupportChats } from "@/lib/services/admin-data.service";

export async function GET(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json(
      { error: "غير مصرح لك بهذه العملية" },
      { status: 401 }
    );
  }

  const chats = await listSupportChats(200);
  const unreadChatsCount = chats.filter((c) => c.unreadByAdmin > 0).length;
  const unreadMessagesCount = chats.reduce(
    (sum, c) => sum + (c.unreadByAdmin || 0),
    0
  );

  return NextResponse.json({
    chats,
    unreadChatsCount,
    unreadMessagesCount,
  });
}
