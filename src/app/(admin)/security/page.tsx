import { ShieldCheck, ShieldAlert, Lock, Activity, Upload, UserX } from "lucide-react";
import { AdminPageFrame } from "@/components/AdminPageFrame";
import { getAppCheckEnforcementMode } from "@/lib/firebase/admin";
import { requireAdminSession } from "@/lib/firebase/session";
import { listSecurityEvents } from "@/lib/services/admin-data.service";
import { DEFAULT_RATE_LIMITS } from "@/lib/services/rate-limit.service";

export const dynamic = "force-dynamic";

const EVENT_LABELS_AR: Record<string, string> = {
  app_check_failed: "فشل App Check",
  rate_limit_exceeded: "تجاوز حد الطلبات",
  anonymous_abuse_blocked: "حظر إساءة مستخدم مجهول",
  upload_rejected: "رفض رفع ملف",
  unauthorized_access: "محاولة وصول غير مصرح",
  suspicious_activity: "نشاط مشبوه",
  security_config_changed: "تغيير إعداد أمان",
};

const SEVERITY_BADGE: Record<string, string> = {
  low: "bg-etaam-soft text-etaam-ink-muted",
  medium: "bg-etaam-amber-light text-etaam-amber",
  high: "bg-etaam-danger-light text-etaam-danger",
  critical: "bg-rose-600 text-white",
};

export default async function SecurityMonitoringPage() {
  await requireAdminSession();
  const events = await listSecurityEvents(100);
  const appCheckMode = getAppCheckEnforcementMode();

  const rateLimitCount = events.filter(
    (e) => e.eventType === "rate_limit_exceeded" || e.eventType === "anonymous_abuse_blocked"
  ).length;
  const uploadRejectedCount = events.filter((e) => e.eventType === "upload_rejected").length;
  const appCheckFailedCount = events.filter((e) => e.eventType === "app_check_failed").length;
  const unauthorizedCount = events.filter((e) => e.eventType === "unauthorized_access").length;

  return (
    <AdminPageFrame
      title="الأمان ومراقبة الإساءة"
      subtitle="مراقبة Firebase App Check، حدود الطلبات (Rate Limiting)، حماية رفع الملفات، وسجل الأحداث الأمنية لحظة بلحظة"
    >
      <div className="space-y-6">
        {/* Status & KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="etaam-card kpi-indigo p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-etaam-ink-muted">وضع Firebase App Check</p>
                <p className="font-display text-xl font-black text-etaam-ink mt-1.5">
                  {appCheckMode === "enforce" ? "تفعيل إلزامي (Enforce)" : "وضع المراقبة (Monitor)"}
                </p>
              </div>
              <div className="h-10 w-10 rounded-2xl bg-indigo-500/15 text-etaam-indigo flex items-center justify-center">
                <ShieldCheck className="h-5 w-5" />
              </div>
            </div>
            <p className="text-xs text-etaam-ink-muted mt-2">
              {appCheckFailedCount} تنبيه App Check مسجل
            </p>
          </div>

          <div className="etaam-card kpi-peach p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-etaam-ink-muted">مخالفات حدود الطلبات</p>
                <p className="font-display text-3xl font-black text-etaam-primary tabular-nums mt-1">
                  {rateLimitCount}
                </p>
              </div>
              <div className="h-10 w-10 rounded-2xl bg-orange-500/15 text-etaam-primary flex items-center justify-center">
                <Activity className="h-5 w-5" />
              </div>
            </div>
            <p className="text-xs text-etaam-ink-muted mt-2">
              يشمل الحسابات المسجّلة والمجهولة
            </p>
          </div>

          <div className="etaam-card kpi-gold p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-etaam-ink-muted">ملفات مرفوضة عند الرفع</p>
                <p className="font-display text-3xl font-black text-etaam-amber tabular-nums mt-1">
                  {uploadRejectedCount}
                </p>
              </div>
              <div className="h-10 w-10 rounded-2xl bg-amber-500/15 text-etaam-amber flex items-center justify-center">
                <Upload className="h-5 w-5" />
              </div>
            </div>
            <p className="text-xs text-etaam-ink-muted mt-2">
              الحد الأقصى 5 MB • JPEG / PNG / WebP فقط
            </p>
          </div>

          <div className="etaam-card kpi-sky p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-etaam-ink-muted">محاولات وصول غير مصرح</p>
                <p className="font-display text-3xl font-black text-etaam-danger tabular-nums mt-1">
                  {unauthorizedCount}
                </p>
              </div>
              <div className="h-10 w-10 rounded-2xl bg-rose-500/15 text-etaam-danger flex items-center justify-center">
                <UserX className="h-5 w-5" />
              </div>
            </div>
            <p className="text-xs text-etaam-ink-muted mt-2">
              مراقبة محاولات الاختراق أو الاستيلاء
            </p>
          </div>
        </section>

        {/* Active Rate Limits Reference */}
        <section className="etaam-card p-5">
          <div className="flex items-center gap-2 mb-4">
            <Lock className="h-4 w-4 text-etaam-primary" />
            <h2 className="font-display font-extrabold text-base text-etaam-ink">
              حدود الطلبات المفعّلة على الخادم (Rate Limits)
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {(
              [
                { key: "create_food", label: "إنشاء إعلان طعام" },
                { key: "upload_image", label: "رفع الصور" },
                { key: "submit_report", label: "إرسال البلاغات" },
                { key: "search_requests", label: "طلبات البحث الجغرافي" },
                { key: "update_listing", label: "تحديث إعلان طعام" },
                { key: "auth_session", label: "محاولات تسجيل الدخول" },
              ] as const
            ).map((op) => {
              const cfg = DEFAULT_RATE_LIMITS[op.key];
              const unit = cfg.authenticated.windowSeconds === 60 ? "دقيقة" : cfg.authenticated.windowSeconds === 900 ? "15 دقيقة" : "ساعة";
              return (
                <div
                  key={op.key}
                  className="rounded-xl border border-etaam-border bg-etaam-canvas/60 p-3.5"
                >
                  <p className="font-bold text-etaam-ink">{op.label}</p>
                  <p className="text-etaam-ink-muted mt-1">
                    مسجّل: <strong className="text-etaam-ink">{cfg.authenticated.maxRequests} / {unit}</strong> •
                    مجهول: <strong className="text-etaam-primary">{cfg.anonymous.maxRequests} / {unit}</strong>
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Security Events Table */}
        <section className="etaam-card overflow-hidden">
          <div className="p-5 border-b border-etaam-border flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-etaam-danger" />
            <div>
              <h2 className="font-display font-extrabold text-base text-etaam-ink">
                سجل الأحداث الأمنية ومحاولات الإساءة
              </h2>
              <p className="text-xs text-etaam-ink-muted">
                سجل منقّى خالٍ من كلمات المرور أو الرموز الحساسة (آخر 100 حدث)
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-etaam-canvas/70 text-xs text-etaam-ink-muted border-b border-etaam-border">
                <tr>
                  <th className="py-3 px-4 font-bold">الحدث</th>
                  <th className="py-3 px-4 font-bold">الخطورة</th>
                  <th className="py-3 px-4 font-bold">العملية</th>
                  <th className="py-3 px-4 font-bold">المستخدم</th>
                  <th className="py-3 px-4 font-bold">السبب</th>
                  <th className="py-3 px-4 font-bold">الوقت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-etaam-border/70">
                {events.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-etaam-ink-muted">
                      لا توجد أحداث أمنية أو محاولات إساءة مسجلة حالياً — النظام مستقر.
                    </td>
                  </tr>
                ) : (
                  events.map((ev) => (
                    <tr key={ev.id} className="hover:bg-etaam-soft/40 transition-colors">
                      <td className="py-3 px-4 text-xs font-bold text-etaam-ink">
                        {EVENT_LABELS_AR[ev.eventType] ?? ev.eventType}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            SEVERITY_BADGE[ev.severity] ?? SEVERITY_BADGE.medium
                          }`}
                        >
                          {ev.severity}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-etaam-ink-muted">
                        {ev.operation}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {ev.uid ? (
                          <span className="font-mono text-etaam-ink">
                            {ev.uid.slice(0, 12)}…
                            {ev.isAnonymous ? " (مجهول)" : ""}
                          </span>
                        ) : (
                          <span className="text-etaam-ink-muted">غير مصادق</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-etaam-ink-muted max-w-xs truncate">
                        {ev.reason}
                      </td>
                      <td className="py-3 px-4 text-xs text-etaam-ink-muted tabular-nums">
                        {ev.createdAt
                          ? new Date(ev.createdAt).toLocaleString("ar-SA")
                          : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AdminPageFrame>
  );
}
