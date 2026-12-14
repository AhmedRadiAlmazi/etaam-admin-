"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  UserPlus,
  CheckCircle2,
  Smartphone,
  UserCheck,
  UserX,
  Plus,
  X,
  UtensilsCrossed,
  Loader2,
  Search,
  Download,
  Pencil,
  Trash2,
  Ban,
  ShieldAlert,
  Activity,
  Clock,
} from "lucide-react";
import {
  FOOD_STATUS_LABELS_AR,
  type AdminUserRecord,
  type DeviceRecord,
  type FoodItemRecord,
} from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";
import { exportRowsToCsv } from "@/lib/utils/csv-export";
import { SearchableSelect } from "./SearchableSelect";
import { useAdminFeedback } from "./AdminFeedbackProvider";

function formatShortDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("ar-EG", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getUserActivityMeta(iso: string): {
  label: string;
  relative: string;
  tone: "online" | "today" | "offline";
} {
  if (!iso) {
    return { label: "غير نشط", relative: "لا يوجد دخول مسجل", tone: "offline" };
  }
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) {
    return { label: "غير نشط", relative: "—", tone: "offline" };
  }
  const diffMs = Math.max(0, Date.now() - ts);
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  let relative: string;
  if (diffMins < 2) {
    relative = "الآن";
  } else if (diffMins < 60) {
    relative = `قبل ${diffMins} دقيقة`;
  } else if (diffHours < 24) {
    relative =
      diffHours === 1
        ? "قبل ساعة"
        : diffHours === 2
          ? "قبل ساعتين"
          : `قبل ${diffHours} ساعات`;
  } else if (diffDays === 1) {
    relative = "أمس";
  } else if (diffDays === 2) {
    relative = "قبل يومين";
  } else {
    relative = `قبل ${diffDays} أيام`;
  }

  if (diffMins <= 15) {
    return { label: "نشط الآن", relative, tone: "online" };
  }
  if (diffHours < 24) {
    return { label: "نشط اليوم", relative, tone: "today" };
  }
  return { label: "غير نشط", relative, tone: "offline" };
}

export function UsersManager({
  initialAdmins,
  initialDevices,
}: {
  initialAdmins: AdminUserRecord[];
  initialDevices: DeviceRecord[];
}) {
  const router = useRouter();
  const { confirm, toast } = useAdminFeedback();
  const [tab, setTab] = useState<"devices" | "admins">("devices");
  const [accountFilter, setAccountFilter] = useState<
    "all" | "with_account" | "without_account"
  >("all");
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [deviceSearch, setDeviceSearch] = useState("");
  const [adminSearch, setAdminSearch] = useState("");
  const [adminRoleFilter, setAdminRoleFilter] = useState<"all" | "super_admin" | "moderator">("all");
  const [adminStatusFilter, setAdminStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [editingAdmin, setEditingAdmin] = useState<AdminUserRecord | null>(null);
  const [editAdminName, setEditAdminName] = useState("");
  const [editAdminRole, setEditAdminRole] = useState<"moderator" | "super_admin">("moderator");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<"moderator" | "super_admin">("moderator");
  const [busy, setBusy] = useState(false);
  const [showCreateAdmin, setShowCreateAdmin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [historyDevice, setHistoryDevice] = useState<DeviceRecord | null>(null);
  const [historyItems, setHistoryItems] = useState<FoodItemRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [banDeviceTarget, setBanDeviceTarget] = useState<DeviceRecord | null>(null);
  const [banDurationHours, setBanDurationHours] = useState<number | null>(24);
  const [banReason, setBanReason] = useState("مخالفة سياسات وقوانين منصة إطعام");
  const [banBusy, setBanBusy] = useState(false);

  function isDeviceCurrentlyBanned(dev: DeviceRecord): boolean {
    if (dev.isBanned) return true;
    if (dev.bannedUntil) {
      const ts = new Date(dev.bannedUntil).getTime();
      if (!Number.isNaN(ts) && ts > Date.now()) return true;
    }
    return false;
  }

  async function handleConfirmBan() {
    if (!banDeviceTarget) return;
    setBanBusy(true);
    try {
      await adminFetch("/api/users/ban", {
        method: "POST",
        body: JSON.stringify({
          deviceId: banDeviceTarget.deviceId,
          deviceIds: (banDeviceTarget.linkedDevices ?? []).map((d) => d.deviceId),
          uid: banDeviceTarget.uid,
          action: "ban",
          durationHours: banDurationHours,
          reason: banReason.trim() || "مخالفة سياسات وقوانين منصة إطعام",
        }),
      });
      toast.success(
        "تم تنفيذ الحظر",
        banDurationHours === null
          ? "تم حظر الجهاز بشكل دائم من النشر والتفاعل."
          : "تم تطبيق الحظر المؤقت على الجهاز بنجاح."
      );
      setBanDeviceTarget(null);
      router.refresh();
    } catch (err) {
      toast.error(
        "تعذر تنفيذ الحظر",
        err instanceof Error ? err.message : "حدث خطأ غير متوقع"
      );
    } finally {
      setBanBusy(false);
    }
  }

  async function handleUnbanDevice(dev: DeviceRecord) {
    const ok = await confirm({
      title: "رفع الحظر عن الجهاز؟",
      description: `سيتمكن صاحب الجهاز (${dev.donorDisplayName || dev.deviceId.slice(0, 10)}) من النشر والتفاعل مجدداً.`,
      confirmLabel: "رفع الحظر",
      cancelLabel: "إلغاء",
    });
    if (!ok) return;
    setBanBusy(true);
    try {
      await adminFetch("/api/users/ban", {
        method: "POST",
        body: JSON.stringify({
          deviceId: dev.deviceId,
          deviceIds: (dev.linkedDevices ?? []).map((d) => d.deviceId),
          uid: dev.uid,
          action: "unban",
        }),
      });
      toast.success("تم رفع الحظر", "أصبح الجهاز مفعّلاً مجدداً.");
      router.refresh();
    } catch (err) {
      toast.error(
        "تعذر رفع الحظر",
        err instanceof Error ? err.message : "حدث خطأ غير متوقع"
      );
    } finally {
      setBanBusy(false);
    }
  }

  async function handleOpenHistory(dev: DeviceRecord) {
    setHistoryDevice(dev);
    setHistoryItems([]);
    setHistoryLoading(true);
    try {
      const qs = new URLSearchParams();
      if (dev.uid) qs.set("uid", dev.uid);
      if (dev.deviceId) qs.set("deviceId", dev.deviceId);
      const data = (await adminFetch(
        `/api/users/history?${qs.toString()}`
      )) as { items?: FoodItemRecord[] };
      setHistoryItems(data.items ?? []);
    } catch {
      setHistoryItems([]);
    } finally {
      setHistoryLoading(false);
    }
  }

  const withAccountCount = initialDevices.filter((d) => d.hasAccount).length;
  const withoutAccountCount = initialDevices.length - withAccountCount;

  const visibleDevices = useMemo(() => {
    const q = deviceSearch.trim().toLowerCase();
    return initialDevices.filter((d) => {
      if (accountFilter === "with_account" && !d.hasAccount) return false;
      if (accountFilter === "without_account" && d.hasAccount) return false;
      if (platformFilter !== "all" && d.platform.toLowerCase() !== platformFilter) return false;
      if (!q) return true;
      return (
        d.donorDisplayName.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        d.deviceId.toLowerCase().includes(q) ||
        d.deviceModel.toLowerCase().includes(q) ||
        d.platform.toLowerCase().includes(q)
      );
    });
  }, [initialDevices, accountFilter, platformFilter, deviceSearch]);

  const filteredAdmins = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    return initialAdmins.filter((a) => {
      if (adminRoleFilter !== "all" && a.role !== adminRoleFilter) return false;
      if (adminStatusFilter === "active" && !a.isActive) return false;
      if (adminStatusFilter === "inactive" && a.isActive) return false;
      if (!q) return true;
      return (
        a.displayName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.uid.toLowerCase().includes(q)
      );
    });
  }, [initialAdmins, adminSearch, adminRoleFilter, adminStatusFilter]);

  function handleExportCsv() {
    if (tab === "devices") {
      exportRowsToCsv(
        "etaam-devices",
        [
          { header: "الاسم", value: (d) => d.donorDisplayName || "مستخدم بدون اسم" },
          { header: "البريد", value: (d) => d.email },
          { header: "معرف الجهاز", value: (d) => d.deviceId },
          { header: "النظام", value: (d) => d.platform },
          { header: "الموديل", value: (d) => d.deviceModel },
          { header: "لديه حساب", value: (d) => (d.hasAccount ? "نعم" : "لا") },
          { header: "المنشورات", value: (d) => d.publishedCount },
          { header: "المستلمة", value: (d) => d.claimedCount },
          { header: "آخر نشاط", value: (d) => d.lastActiveAt },
        ],
        visibleDevices
      );
    } else {
      exportRowsToCsv(
        "etaam-admins",
        [
          { header: "UID", value: (a) => a.uid },
          { header: "الاسم", value: (a) => a.displayName },
          { header: "البريد", value: (a) => a.email },
          { header: "الصلاحية", value: (a) => a.role },
          { header: "الحالة", value: (a) => (a.isActive ? "مفعّل" : "موقوف") },
        ],
        filteredAdmins
      );
    }
  }

  async function handleAddAdmin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch("/api/users", {
        method: "POST",
        body: JSON.stringify({ email, displayName, role }),
      });
      setEmail("");
      setDisplayName("");
      setFeedback("تمت إضافة المدير بنجاح.");
      setShowCreateAdmin(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر إضافة المدير");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(uid: string, isActive: boolean) {
    setError(null);
    setBusy(true);
    try {
      await adminFetch("/api/users", {
        method: "PATCH",
        body: JSON.stringify({ uid, isActive }),
      });
      toast.success(
        isActive ? "تم التفعيل" : "تم التعطيل",
        isActive ? "تم تفعيل حساب المشرف." : "تم تعطيل حساب المشرف وإبطال جلساته فوراً."
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحديث الحساب");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAdminEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAdmin) return;
    setError(null);
    setBusy(true);
    try {
      await adminFetch("/api/users", {
        method: "PATCH",
        body: JSON.stringify({
          uid: editingAdmin.uid,
          displayName: editAdminName,
          role: editAdminRole,
        }),
      });
      setEditingAdmin(null);
      toast.success("تم التعديل", "تم تحديث بيانات وصلاحية المشرف بنجاح.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تعديل بيانات المشرف");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAdmin(admin: AdminUserRecord) {
    const ok = await confirm({
      title: `حذف صلاحية المشرف «${admin.displayName || admin.email}»؟`,
      description:
        "سيتم إزالة هذا الحساب من طاقم الإدارة وإبطال جميع جلساته فوراً.",
      confirmLabel: "نعم، حذف المشرف",
      cancelLabel: "إلغاء",
      tone: "danger",
    });
    if (!ok) return;
    setError(null);
    setBusy(true);
    try {
      await adminFetch(`/api/users?uid=${encodeURIComponent(admin.uid)}`, {
        method: "DELETE",
      });
      toast.success("تم الحذف", "تم حذف المشرف وإبطال جلساته فوراً.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حذف المشرف");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Main Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("devices")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
            tab === "devices"
              ? "bg-etaam-primary text-white border-etaam-primary shadow-sm"
              : "bg-etaam-surface text-etaam-ink-muted border-etaam-border hover:bg-etaam-soft"
          }`}
        >
          <Smartphone className="h-4 w-4" />
          <span>الأجهزة المثبّتة ({initialDevices.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab("admins")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
            tab === "admins"
              ? "bg-etaam-primary text-white border-etaam-primary shadow-sm"
              : "bg-etaam-surface text-etaam-ink-muted border-etaam-border hover:bg-etaam-soft"
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>حسابات الإدارة ({initialAdmins.length})</span>
        </button>

        <button
          type="button"
          onClick={handleExportCsv}
          className="etaam-btn-secondary mr-auto"
        >
          <Download className="h-4 w-4" />
          <span>تصدير CSV</span>
        </button>
      </div>

      {tab === "devices" ? (
        <div className="space-y-5">
          {/* Device Breakdown Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="etaam-card p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-etaam-ink-muted">إجمالي الأجهزة</p>
                <p className="text-2xl font-bold tabular-nums mt-1">
                  {initialDevices.length}
                </p>
              </div>
              <Smartphone className="h-6 w-6 text-etaam-primary" />
            </div>

            <div className="etaam-card p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-etaam-ink-muted">أجهزة بحساب مسجّل</p>
                <p className="text-2xl font-bold text-etaam-primary tabular-nums mt-1">
                  {withAccountCount}
                </p>
              </div>
              <UserCheck className="h-6 w-6 text-etaam-primary" />
            </div>

            <div className="etaam-card p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-etaam-ink-muted">
                  أجهزة بدون حساب (استخدام مباشر)
                </p>
                <p className="text-2xl font-bold text-etaam-amber tabular-nums mt-1">
                  {withoutAccountCount}
                </p>
              </div>
              <UserX className="h-6 w-6 text-etaam-amber" />
            </div>
          </div>

          {/* Account Filter + Search */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { key: "all", label: `الكل (${initialDevices.length})` },
                {
                  key: "without_account",
                  label: `بدون حساب (${withoutAccountCount})`,
                },
                { key: "with_account", label: `بحساب (${withAccountCount})` },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setAccountFilter(
                      item.key as "all" | "with_account" | "without_account"
                    )
                  }
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                    accountFilter === item.key
                      ? "bg-etaam-light text-etaam-primary border-etaam-primary/30"
                      : "bg-etaam-surface text-etaam-ink-muted border-etaam-border hover:bg-etaam-soft"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="w-full sm:w-40">
                <SearchableSelect
                  size="sm"
                  value={platformFilter}
                  onChange={setPlatformFilter}
                  options={[
                    { value: "all", label: "كل الأنظمة" },
                    { value: "android", label: "Android" },
                    { value: "ios", label: "iOS" },
                    { value: "web", label: "Web" },
                    { value: "other", label: "أخرى" },
                  ]}
                  ariaLabel="تصفية بنظام التشغيل"
                />
              </div>
              <div className="relative flex-1 sm:w-64">
                <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={deviceSearch}
                  onChange={(e) => setDeviceSearch(e.target.value)}
                  placeholder="بحث بالاسم، البريد، أو معرف الجهاز..."
                  className="etaam-input pr-9 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="etaam-card overflow-x-auto">
            {visibleDevices.length === 0 ? (
              <div className="p-10 text-center text-sm text-etaam-ink-muted">
                لا توجد أجهزة مسجلة مطابقة حالياً. ستُسجل الأجهزة تلقائياً فور فتح تطبيق إطعام.
              </div>
            ) : (
              <table className="w-full text-sm text-right">
                <thead className="bg-etaam-soft/60 border-b border-etaam-border text-xs font-semibold text-etaam-ink-muted">
                  <tr>
                    <th className="py-3.5 px-5">المستخدم / الجهاز</th>
                    <th className="py-3.5 px-4">النظام</th>
                    <th className="py-3.5 px-4">حالة الحساب</th>
                    <th className="py-3.5 px-4">حالة النشاط وآخر دخول</th>
                    <th className="py-3.5 px-4">المساهمات</th>
                    <th className="py-3.5 px-5">الإجراءات وسجل النشاط</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-etaam-border/60">
                  {visibleDevices.map((dev) => (
                    <tr
                      key={dev.deviceId}
                      className="hover:bg-etaam-canvas/50 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-etaam-ink">
                          {dev.donorDisplayName || "مستخدم بدون اسم"}
                        </p>
                        {dev.email ? (
                          <p className="text-xs text-etaam-primary font-medium">
                            {dev.email}
                          </p>
                        ) : null}
                        <p className="font-mono text-[11px] text-etaam-ink-muted">
                          #{dev.deviceId.slice(0, 8)}
                          {dev.deviceModel ? ` • ${dev.deviceModel}` : ""}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 uppercase text-xs font-semibold text-etaam-ink-muted">
                        {dev.platform}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                              dev.hasAccount
                                ? "bg-etaam-light text-etaam-primary"
                                : "bg-etaam-amber-light text-etaam-amber"
                            }`}
                          >
                            {dev.hasAccount ? "حساب موثّق ✓" : "زائر بدون حساب"}
                          </span>
                          {isDeviceCurrentlyBanned(dev) ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-etaam-danger-light text-etaam-danger">
                              <Ban className="h-3 w-3" />
                              {dev.isBanned
                                ? "محظور نهائياً"
                                : `محظور حتى ${formatShortDate(dev.bannedUntil ?? "")}`}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {(() => {
                          const activity = getUserActivityMeta(dev.lastActiveAt);
                          return (
                            <div className="space-y-1">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  activity.tone === "online"
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : activity.tone === "today"
                                      ? "bg-etaam-amber-light text-etaam-amber"
                                      : "bg-etaam-soft text-etaam-ink-muted"
                                }`}
                              >
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    activity.tone === "online"
                                      ? "bg-emerald-500 animate-pulse"
                                      : activity.tone === "today"
                                        ? "bg-etaam-amber"
                                        : "bg-etaam-ink-muted/60"
                                  }`}
                                />
                                {activity.label}
                              </span>
                              <p className="text-[11px] font-semibold text-etaam-ink tabular-nums">
                                {activity.relative}
                              </p>
                              <p className="text-[10.5px] text-etaam-ink-muted tabular-nums">
                                {formatShortDate(dev.lastActiveAt)}
                              </p>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-4 text-xs tabular-nums">
                        <span className="font-bold text-etaam-ink">
                          {dev.publishedCount} وجبة
                        </span>
                        {dev.claimedCount > 0 ? (
                          <span className="block text-[11px] text-etaam-cooling">
                            {dev.claimedCount} تم استلامها
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenHistory(dev)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-etaam-border bg-etaam-surface hover:bg-etaam-soft px-3 py-1.5 text-xs font-bold text-etaam-ink transition-colors"
                          >
                            <Activity className="h-3.5 w-3.5 text-etaam-primary" />
                            <span>
                              سجل النشاط
                              {(dev.linkedDevices?.length ?? 0) > 1
                                ? ` (${dev.linkedDevices!.length})`
                                : ""}
                            </span>
                          </button>
                          {isDeviceCurrentlyBanned(dev) ? (
                            <button
                              type="button"
                              disabled={banBusy}
                              onClick={() => handleUnbanDevice(dev)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-etaam-primary/30 bg-etaam-light hover:bg-etaam-primary/15 px-3 py-1.5 text-xs font-bold text-etaam-primary transition-colors"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              <span>رفع الحظر</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={banBusy}
                              onClick={() => {
                                setBanDeviceTarget(dev);
                                setBanDurationHours(24);
                                setBanReason("مخالفة سياسات وقوانين منصة إطعام");
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-etaam-danger/30 bg-etaam-danger-light hover:bg-etaam-danger/15 px-3 py-1.5 text-xs font-bold text-etaam-danger transition-colors"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>حظر الجهاز</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Ban Device Modal */}
          {banDeviceTarget ? (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
              <div className="etaam-card w-full max-w-md overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-etaam-border">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-xl bg-etaam-danger-light text-etaam-danger flex items-center justify-center">
                      <ShieldAlert className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-display font-extrabold text-base text-etaam-ink">
                        حظر الجهاز من النشر والتفاعل
                      </h3>
                      <p className="text-xs text-etaam-ink-muted">
                        {banDeviceTarget.donorDisplayName ||
                          banDeviceTarget.email ||
                          `#${banDeviceTarget.deviceId.slice(0, 12)}`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBanDeviceTarget(null)}
                    className="p-2 rounded-xl text-etaam-ink-muted hover:bg-etaam-soft"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-etaam-ink mb-2">
                      مدة الحظر
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {[
                        { label: "24 ساعة", hours: 24 },
                        { label: "3 أيام", hours: 72 },
                        { label: "7 أيام", hours: 168 },
                        { label: "30 يوماً", hours: 720 },
                        { label: "حظر دائم", hours: null },
                      ].map((opt) => {
                        const active = banDurationHours === opt.hours;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => setBanDurationHours(opt.hours)}
                            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                              active
                                ? "bg-etaam-danger text-white border-etaam-danger"
                                : "bg-etaam-surface text-etaam-ink border-etaam-border hover:bg-etaam-soft"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-etaam-ink mb-1.5">
                      سبب الحظر (يظهر للمستخدم في التطبيق)
                    </label>
                    <textarea
                      rows={3}
                      value={banReason}
                      onChange={(e) => setBanReason(e.target.value)}
                      className="etaam-input text-xs leading-relaxed"
                      placeholder="مثال: نشر منشورات غير حقيقية ومخالفة سياسات إطعام"
                    />
                  </div>

                  <p className="text-[11px] text-etaam-ink-muted leading-relaxed">
                    سيتمكن المستخدم من التصفح فقط مع منعه تماماً من النشر أو الإيداع أو التفاعل من هذا الجهاز حتى لو سجّل دخولاً بحساب آخر.
                  </p>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setBanDeviceTarget(null)}
                      className="px-4 py-2 rounded-xl text-xs font-bold border border-etaam-border text-etaam-ink hover:bg-etaam-soft"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      disabled={banBusy}
                      onClick={handleConfirmBan}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-etaam-danger text-white hover:opacity-95 disabled:opacity-60"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      <span>{banBusy ? "جاري التطبيق..." : "تأكيد الحظر"}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* Device / User Food History Modal */}
          {historyDevice ? (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
              <div className="etaam-card w-full max-w-2xl max-h-[82dvh] flex flex-col overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-etaam-border">
                  <div>
                    <h3 className="font-display font-extrabold text-base text-etaam-ink">
                      سجل نشاط{" "}
                      {historyDevice.donorDisplayName ||
                        historyDevice.email ||
                        `الجهاز #${historyDevice.deviceId.slice(0, 8)}`}
                    </h3>
                    <p className="text-xs text-etaam-ink-muted mt-0.5">
                      {historyDevice.hasAccount
                        ? `حساب موثّق${historyDevice.email ? ` • ${historyDevice.email}` : ""}`
                        : "جهاز زائر — ستتوثق مساهماته تلقائياً عند تسجيل الدخول"}
                      {historyDevice.lastActiveAt
                        ? ` • آخر دخول: ${formatShortDate(historyDevice.lastActiveAt)}`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHistoryDevice(null)}
                    className="p-2 rounded-xl text-etaam-ink-muted hover:bg-etaam-soft"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="p-5 overflow-y-auto space-y-5">
                  {/* Linked Devices / Login Sessions Activity Log */}
                  {(historyDevice.linkedDevices?.length ?? 0) > 0 ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-extrabold text-etaam-ink flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-etaam-primary" />
                          <span>
                            سجل الأجهزة والدخول ({historyDevice.linkedDevices!.length})
                          </span>
                        </h4>
                      </div>
                      <div className="space-y-2">
                        {historyDevice.linkedDevices!.map((sess) => {
                          const act = getUserActivityMeta(sess.lastActiveAt);
                          return (
                            <div
                              key={sess.deviceId}
                              className="rounded-xl border border-etaam-border bg-etaam-canvas/40 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-mono font-bold text-etaam-ink truncate">
                                  #{sess.deviceId.slice(0, 12)}
                                  {sess.deviceModel ? ` • ${sess.deviceModel}` : ""}
                                </p>
                                <p className="text-[11px] text-etaam-ink-muted mt-0.5">
                                  {sess.platform.toUpperCase()} •{" "}
                                  {sess.hasAccount ? "دخول بحساب" : "جلسة زائر"}
                                </p>
                              </div>
                              <div className="text-left shrink-0 tabular-nums">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                    act.tone === "online"
                                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                      : act.tone === "today"
                                        ? "bg-etaam-amber-light text-etaam-amber"
                                        : "bg-etaam-soft text-etaam-ink-muted"
                                  }`}
                                >
                                  {act.label} ({act.relative})
                                </span>
                                <p className="text-[10.5px] text-etaam-ink-muted mt-0.5">
                                  {formatShortDate(sess.lastActiveAt)}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {/* Published Food History */}
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-extrabold text-etaam-ink flex items-center gap-1.5">
                      <UtensilsCrossed className="h-3.5 w-3.5 text-etaam-primary" />
                      <span>سجل الأطعمة المنشورة</span>
                    </h4>
                  {historyLoading ? (
                    <div className="py-12 flex items-center justify-center gap-2 text-sm text-etaam-ink-muted">
                      <Loader2 className="h-5 w-5 animate-spin text-etaam-primary" />
                      <span>جاري جلب سجل الأطعمة...</span>
                    </div>
                  ) : historyItems.length === 0 ? (
                    <div className="py-12 text-center text-sm text-etaam-ink-muted">
                      لم ينشر هذا الجهاز أي أطعمة حتى الآن.
                    </div>
                  ) : (
                    historyItems.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-etaam-border bg-etaam-canvas/50 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-etaam-ink truncate">
                            {item.title}
                          </p>
                          <p className="text-xs text-etaam-ink-muted mt-0.5 truncate">
                            {item.categoryNameAr} • {item.binName} •{" "}
                            {formatShortDate(item.publishedAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {item.donorHasAccount ? (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-etaam-light text-etaam-primary">
                              موثّق ✓
                            </span>
                          ) : null}
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-etaam-soft text-etaam-ink">
                            {FOOD_STATUS_LABELS_AR[item.status]}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-6">
          {error ? (
            <div className="rounded-xl bg-etaam-danger-light border border-etaam-danger/20 px-4 py-3 text-sm text-etaam-danger">
              {error}
            </div>
          ) : null}
          {feedback ? (
            <div className="rounded-xl bg-etaam-light border border-etaam-primary/20 px-4 py-3 text-sm text-etaam-dark flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-etaam-primary shrink-0" />
              <span>{feedback}</span>
            </div>
          ) : null}

          {!showCreateAdmin ? (
            <div className="etaam-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="font-bold text-base text-etaam-ink">
                  طاقم الإدارة والمشرفون ({initialAdmins.length})
                </h2>
                <p className="text-xs text-etaam-ink-muted mt-0.5">
                  يُشترط وجود البريد مسبقاً في Firebase Authentication، وتُحصر الإضافة بصلاحية المدير العام
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateAdmin(true)}
                className="etaam-btn-primary shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>إنشاء / إضافة مشرف</span>
              </button>
            </div>
          ) : (
          <form
            onSubmit={handleAddAdmin}
            className="etaam-card p-6 grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            <div className="md:col-span-3 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-lg text-etaam-ink">
                  إضافة مشرف أو مدير
                </h2>
                <p className="text-xs text-etaam-ink-muted mt-0.5">
                  يُشترط وجود البريد مسبقاً في Firebase Authentication، وتُحصر الإضافة بصلاحية المدير العام
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateAdmin(false)}
                className="etaam-btn-secondary shrink-0 px-3 py-1.5 text-xs"
              >
                <X className="h-4 w-4" />
                <span>إلغاء</span>
              </button>
            </div>

            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="البريد الإلكتروني *"
              className="etaam-input"
            />
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="الاسم الظاهر"
              className="etaam-input"
            />
            <SearchableSelect
              value={role}
              onChange={(val) => setRole(val as "moderator" | "super_admin")}
              options={[
                { value: "moderator", label: "مشرف (Moderator)" },
                { value: "super_admin", label: "مدير عام (Super Admin)" },
              ]}
              ariaLabel="صلاحية المشرف"
            />

            <div className="md:col-span-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateAdmin(false)}
                className="etaam-btn-secondary"
              >
                إلغاء
              </button>
              <button type="submit" disabled={busy} className="etaam-btn-primary">
                <UserPlus className="h-4 w-4" />
                <span>منح الصلاحية</span>
              </button>
            </div>
          </form>
          )}

          {/* Admins Filter Bar */}
          <div className="etaam-card p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-6 relative">
              <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={adminSearch}
                onChange={(e) => setAdminSearch(e.target.value)}
                placeholder="بحث باسم المشرف أو البريد الإلكتروني..."
                className="etaam-input pr-10"
              />
            </div>
            <div className="sm:col-span-3">
              <SearchableSelect
                value={adminRoleFilter}
                onChange={(val) =>
                  setAdminRoleFilter(val as "all" | "super_admin" | "moderator")
                }
                options={[
                  { value: "all", label: "كل الصلاحيات" },
                  { value: "super_admin", label: "مدير عام" },
                  { value: "moderator", label: "مشرف" },
                ]}
                ariaLabel="تصفية بصلاحية المشرف"
              />
            </div>
            <div className="sm:col-span-3">
              <SearchableSelect
                value={adminStatusFilter}
                onChange={(val) =>
                  setAdminStatusFilter(val as "all" | "active" | "inactive")
                }
                options={[
                  { value: "all", label: "كل الحالات" },
                  { value: "active", label: "نشط فقط" },
                  { value: "inactive", label: "معطّل فقط" },
                ]}
                ariaLabel="تصفية بحالة المشرف"
              />
            </div>
          </div>

          <div className="etaam-card overflow-x-auto">
            {filteredAdmins.length === 0 ? (
              <div className="p-10 text-center text-sm text-etaam-ink-muted">
                {initialAdmins.length === 0 ? (
                  <>لا يوجد مديرون مسجلون في <code>admin_users</code> بعد.</>
                ) : (
                  "لا يوجد مشرفون مطابقون للفلاتر المحددة."
                )}
              </div>
            ) : (
              <table className="w-full text-sm text-right">
                <thead className="bg-etaam-soft/60 border-b border-etaam-border text-xs font-semibold text-etaam-ink-muted">
                  <tr>
                    <th className="py-3.5 px-5">الاسم</th>
                    <th className="py-3.5 px-4">البريد</th>
                    <th className="py-3.5 px-4">الصلاحية</th>
                    <th className="py-3.5 px-4">الحالة</th>
                    <th className="py-3.5 px-5">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-etaam-border/60">
                  {filteredAdmins.map((admin) => (
                    <tr
                      key={admin.uid}
                      className="hover:bg-etaam-canvas/50 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-semibold text-etaam-ink flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-etaam-primary" />
                        <span>{admin.displayName}</span>
                      </td>
                      <td className="py-3.5 px-4 text-etaam-ink-muted">
                        {admin.email}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-etaam-soft text-etaam-ink">
                          {admin.role === "super_admin" ? "مدير عام" : "مشرف"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggle(admin.uid, !admin.isActive)}
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all active:scale-95 ${
                            admin.isActive
                              ? "bg-etaam-light text-etaam-primary"
                              : "bg-etaam-danger-light text-etaam-danger"
                          }`}
                        >
                          {admin.isActive ? "نشط (إيقاف)" : "معطّل (تفعيل)"}
                        </button>
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setEditingAdmin(admin);
                              setEditAdminName(admin.displayName);
                              setEditAdminRole(admin.role);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-etaam-ink bg-etaam-soft hover:bg-etaam-primary/10 hover:text-etaam-primary px-2.5 py-1.5 rounded-lg transition-colors"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>تعديل</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteAdmin(admin)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-etaam-danger hover:bg-etaam-danger-light px-2.5 py-1.5 rounded-lg transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>حذف</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {editingAdmin ? (
            <div
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => !busy && setEditingAdmin(null)}
            >
              <form
                onSubmit={handleSaveAdminEdit}
                onClick={(e) => e.stopPropagation()}
                className="etaam-card w-full max-w-md p-6 space-y-4 shadow-2xl"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base text-etaam-ink">
                    تعديل بيانات المشرف
                  </h3>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setEditingAdmin(null)}
                    className="p-1.5 rounded-lg text-etaam-ink-muted hover:bg-etaam-soft"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">الاسم الظاهر *</label>
                  <input
                    required
                    value={editAdminName}
                    onChange={(e) => setEditAdminName(e.target.value)}
                    className="etaam-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">الصلاحية</label>
                  <SearchableSelect
                    value={editAdminRole}
                    onChange={(val) =>
                      setEditAdminRole(val as "moderator" | "super_admin")
                    }
                    options={[
                      { value: "moderator", label: "مشرف (Moderator)" },
                      { value: "super_admin", label: "مدير عام (Super Admin)" },
                    ]}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setEditingAdmin(null)}
                    className="etaam-btn-secondary"
                  >
                    إلغاء
                  </button>
                  <button type="submit" disabled={busy} className="etaam-btn-primary">
                    حفظ التعديلات
                  </button>
                </div>
              </form>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
