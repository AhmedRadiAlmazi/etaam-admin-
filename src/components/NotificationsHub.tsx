"use client";

import { useState } from "react";
import { Bell, Heart } from "lucide-react";
import type {
  BinRecord,
  HeartfeltMessagesMap,
  NotificationRecord,
} from "@/types";
import { NotificationsManager } from "./NotificationsManager";
import { HeartfeltMessagesEditor } from "./HeartfeltMessagesEditor";

export function NotificationsHub({
  initialNotifications,
  bins,
  initialHeartfeltMessages,
}: {
  initialNotifications: NotificationRecord[];
  bins: BinRecord[];
  initialHeartfeltMessages: HeartfeltMessagesMap;
}) {
  const [tab, setTab] = useState<"broadcast" | "heartfelt">("broadcast");

  return (
    <div className="space-y-6">
      <div className="inline-flex rounded-2xl bg-etaam-surface border border-etaam-border p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setTab("broadcast")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            tab === "broadcast"
              ? "bg-etaam-primary text-white shadow-sm"
              : "text-etaam-ink-muted hover:text-etaam-ink"
          }`}
        >
          <Bell className="h-4 w-4" />
          <span>إرسال وسجل الإشعارات</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("heartfelt")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            tab === "heartfelt"
              ? "bg-rose-500 text-white shadow-sm"
              : "text-etaam-ink-muted hover:text-etaam-ink"
          }`}
        >
          <Heart className="h-4 w-4" />
          <span>الرسائل القلبية التلقائية</span>
        </button>
      </div>

      {tab === "broadcast" ? (
        <NotificationsManager
          initialNotifications={initialNotifications}
          bins={bins}
        />
      ) : (
        <HeartfeltMessagesEditor initialMessages={initialHeartfeltMessages} />
      )}
    </div>
  );
}
