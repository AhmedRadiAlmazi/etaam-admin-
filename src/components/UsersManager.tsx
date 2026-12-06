"use client";

import { useState } from "react";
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
} from "lucide-react";
import type { AdminUserRecord, DeviceRecord } from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";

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

export function UsersManager({
  initialAdmins,
  initialDevices,
}: {
  initialAdmins: AdminUserRecord[];
  initialDevices: DeviceRecord[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"devices" | "admins">("devices");
  const [accountFilter, setAccountFilter] = useState<
    "all" | "with_account" | "without_account"
  >("all");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<"moderator" | "super_admin">("moderator");
  const [busy, setBusy] = useState(false);
  const [showCreateAdmin, setShowCreateAdmin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const withAccountCount = initialDevices.filter((d) => d.hasAccount).length;
  const withoutAccountCount = initialDevices.length - withAccountCount;

  const visibleDevices = initialDevices.filter((d) => {
    if (accountFilter === "with_account") return d.hasAccount;
    if (accountFilter === "without_account") return !d.hasAccount;
    return true;
  });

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
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحديث الحساب");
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

          {/* Account Filter */}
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

          <div className="etaam-card overflow-x-auto">
            {visibleDevices.length === 0 ? (
              <div className="p-10 text-center text-sm text-etaam-ink-muted">
                لا توجد أجهزة مسجلة مطابقة حالياً. ستُسجل الأجهزة تلقائياً فور فتح تطبيق إطعام.
              </div>
            ) : (
              <table className="w-full text-sm text-right">
                <thead className="bg-etaam-soft/60 border-b border-etaam-border text-xs font-semibold text-etaam-ink-muted">
                  <tr>
                    <th className="py-3.5 px-5">معرف الجهاز / الاسم</th>
                    <th className="py-3.5 px-4">النظام</th>
                    <th className="py-3.5 px-4">حالة الحساب</th>
                    <th className="py-3.5 px-4">الإشعارات</th>
                    <th className="py-3.5 px-4">أول تثبيت</th>
                    <th className="py-3.5 px-5">آخر نشاط</th>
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
                        <p className="font-mono text-[11px] text-etaam-ink-muted">
                          #{dev.deviceId.slice(0, 8)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 uppercase text-xs font-semibold text-etaam-ink-muted">
                        {dev.platform}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${
                            dev.hasAccount
                              ? "bg-etaam-light text-etaam-primary"
                              : "bg-etaam-amber-light text-etaam-amber"
                          }`}
                        >
                          {dev.hasAccount ? "بحساب مسجّل" : "بدون حساب"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {dev.notificationsEnabled ? "مفعّلة" : "معطّلة"}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-etaam-ink-muted tabular-nums">
                        {formatShortDate(dev.firstInstalledAt)}
                      </td>
                      <td className="py-3.5 px-5 text-xs text-etaam-ink-muted tabular-nums">
                        {formatShortDate(dev.lastActiveAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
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
            <select
              value={role}
              onChange={(e) =>
                setRole(e.target.value as "moderator" | "super_admin")
              }
              className="etaam-input"
            >
              <option value="moderator">مشرف (Moderator)</option>
              <option value="super_admin">مدير عام (Super Admin)</option>
            </select>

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

          <div className="etaam-card overflow-x-auto">
            {initialAdmins.length === 0 ? (
              <div className="p-10 text-center text-sm text-etaam-ink-muted">
                لا يوجد مديرون مسجلون في <code>admin_users</code> بعد.
              </div>
            ) : (
              <table className="w-full text-sm text-right">
                <thead className="bg-etaam-soft/60 border-b border-etaam-border text-xs font-semibold text-etaam-ink-muted">
                  <tr>
                    <th className="py-3.5 px-5">الاسم</th>
                    <th className="py-3.5 px-4">البريد</th>
                    <th className="py-3.5 px-4">الصلاحية</th>
                    <th className="py-3.5 px-5">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-etaam-border/60">
                  {initialAdmins.map((admin) => (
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
                      <td className="py-3.5 px-5">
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
                          {admin.isActive ? "نشط" : "معطّل"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
