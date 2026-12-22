"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save, CheckCircle2, Lock, Unlock, MessageCircle } from "lucide-react";
import {
  DEFAULT_FEATURE_ACCESS,
  DEFAULT_SUPPORT_SETTINGS,
  FEATURE_LABELS_AR,
  type AppSettingsRecord,
  type FeatureAccessMap,
  type FeatureKey,
  type SupportSettings,
} from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";

export function SettingsManager({
  initialSettings,
  canEdit = true,
}: {
  initialSettings: AppSettingsRecord | null;
  canEdit?: boolean;
}) {
  const router = useRouter();
  const [searchRadiusKm, setSearchRadiusKm] = useState(
    String(initialSettings?.searchRadiusKm ?? 5)
  );
  const [maxPendingDepositMinutes, setMaxPendingDepositMinutes] = useState(
    String(initialSettings?.maxPendingDepositMinutes ?? 60)
  );
  const [autoReportThreshold, setAutoReportThreshold] = useState(
    String(initialSettings?.autoReportThreshold ?? 2)
  );
  const [postClaimReportWindowMinutes, setPostClaimReportWindowMinutes] =
    useState(String(initialSettings?.postClaimReportWindowMinutes ?? 4320));
  const [enableUserAccounts, setEnableUserAccounts] = useState(
    Boolean(initialSettings?.enableUserAccounts)
  );
  const [maintenanceMode, setMaintenanceMode] = useState(
    Boolean(initialSettings?.maintenanceMode)
  );
  const [safetyNoticeAr, setSafetyNoticeAr] = useState(
    initialSettings?.safetyNoticeAr ?? ""
  );
  const [featureAccess, setFeatureAccess] = useState<FeatureAccessMap>(
    initialSettings?.featureAccess ?? { ...DEFAULT_FEATURE_ACCESS }
  );
  const [supportSettings, setSupportSettings] = useState<SupportSettings>({
    ...DEFAULT_SUPPORT_SETTINGS,
    ...(initialSettings?.supportSettings ?? {}),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  function toggleFeature(key: FeatureKey) {
    if (!canEdit) return;
    setFeatureAccess((prev) => {
      const nextValue = !prev[key];
      if (nextValue) {
        setEnableUserAccounts(true);
      }
      return {
        ...prev,
        [key]: nextValue,
      };
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch("/api/settings", {
        method: "PUT",
        body: JSON.stringify({
          searchRadiusKm: Number(searchRadiusKm),
          maxPendingDepositMinutes: Number(maxPendingDepositMinutes),
          autoReportThreshold: Number(autoReportThreshold),
          postClaimReportWindowMinutes: Number(postClaimReportWindowMinutes),
          enableUserAccounts,
          maintenanceMode,
          safetyNoticeAr,
          featureAccess,
          supportSettings,
        }),
      });
      setFeedback("تم حفظ إعدادات النظام وصلاحيات الميزات في Firestore بنجاح.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حفظ الإعدادات");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-3xl">
      {!canEdit ? (
        <div className="rounded-xl bg-etaam-amber-light border border-etaam-amber/30 px-4 py-3 text-sm text-etaam-amber font-medium">
          وضع العرض فقط: تعديل إعدادات التطبيق العامة والصلاحيات متاح للمدير العام (Super Admin) فقط.
        </div>
      ) : null}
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

      <div className="etaam-card p-6 sm:p-7 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              نطاق العرض (كم)
            </label>
            <input
              type="number"
              min="1"
              max="50"
              value={searchRadiusKm}
              onChange={(e) => setSearchRadiusKm(e.target.value)}
              className="etaam-input tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              مهلة الإيداع (دقيقة)
            </label>
            <input
              type="number"
              min="10"
              value={maxPendingDepositMinutes}
              onChange={(e) => setMaxPendingDepositMinutes(e.target.value)}
              className="etaam-input tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              حد البلاغات التلقائي
            </label>
            <input
              type="number"
              min="1"
              value={autoReportThreshold}
              onChange={(e) => setAutoReportThreshold(e.target.value)}
              className="etaam-input tabular-nums"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              نافذة الإبلاغ بعد الاستلام (دقيقة — الافتراضي 4320 = 72 ساعة)
            </label>
            <input
              type="number"
              min="1"
              max="10080"
              disabled={!canEdit}
              value={postClaimReportWindowMinutes}
              onChange={(e) => setPostClaimReportWindowMinutes(e.target.value)}
              className="etaam-input tabular-nums"
            />
            <p className="text-[11px] text-etaam-ink-muted mt-1">
              يُسمح للمستلم المؤكّد بإرسال بلاغ سلامة غذائية خلال هذه المدة من وقت الاستلام المؤكّد (من 1 دقيقة إلى 10080 دقيقة / 7 أيام). يبقى التواصل مع خدمة العملاء متاحاً دائماً بعد انتهاء النافذة.
            </p>
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-etaam-border/70">
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-etaam-canvas/70 border border-etaam-border/70 cursor-pointer">
            <input
              type="checkbox"
              checked={enableUserAccounts}
              onChange={(e) => setEnableUserAccounts(e.target.checked)}
              className="h-4 w-4 mt-0.5 rounded border-etaam-border text-etaam-primary"
            />
            <div>
              <p className="text-sm font-semibold text-etaam-ink">
                إتاحة تسجيل الدخول وإنشاء الحساب في التطبيق
              </p>
              <p className="text-xs text-etaam-ink-muted mt-0.5">
                يتيح للمستخدمين إنشاء حساب اختياري أو الدخول للميزات التي تتطلب حساباً.
              </p>
            </div>
          </label>

          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-etaam-canvas/70 border border-etaam-border/70 cursor-pointer">
            <input
              type="checkbox"
              checked={maintenanceMode}
              onChange={(e) => setMaintenanceMode(e.target.checked)}
              className="h-4 w-4 mt-0.5 rounded border-etaam-border text-etaam-danger"
            />
            <div>
              <p className="text-sm font-semibold text-etaam-ink">
                تفعيل وضع الصيانة المؤقتة
              </p>
              <p className="text-xs text-etaam-ink-muted mt-0.5">
                يُظهر تنبيه صيانة للمستخدمين داخل التطبيق عند الحاجة.
              </p>
            </div>
          </label>
        </div>

        <div>
          <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
            رسالة تنبيه السلامة الغذائية في التطبيق
          </label>
          <textarea
            rows={3}
            value={safetyNoticeAr}
            onChange={(e) => setSafetyNoticeAr(e.target.value)}
            className="etaam-input leading-relaxed"
          />
        </div>
      </div>

      {/* Per-Feature Account Requirement Controls */}
      <div className="etaam-card p-6 sm:p-7 space-y-4">
        <div>
          <h3 className="font-bold text-base text-etaam-ink">
            التحكم في صلاحيات عمليات التطبيق (بدون حساب / يتطلب حساب)
          </h3>
          <p className="text-xs text-etaam-ink-muted mt-1">
            اختر الميزات التي يستطيع المستخدم تنفيذها مباشرةً بدون حساب، والميزات التي تطلب منه تسجيل الدخول أو إنشاء حساب قبل استخدامها.
          </p>
        </div>

        <div className="divide-y divide-etaam-border/70 border border-etaam-border rounded-2xl overflow-hidden">
          {(Object.keys(FEATURE_LABELS_AR) as FeatureKey[]).map((key) => {
            const meta = FEATURE_LABELS_AR[key];
            const requiresAccount = Boolean(featureAccess[key]);
            return (
              <div
                key={key}
                className="p-4 flex items-center justify-between gap-4 bg-etaam-surface hover:bg-etaam-canvas/40 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-etaam-ink">
                    {meta.title}
                  </p>
                  <p className="text-xs text-etaam-ink-muted mt-0.5">
                    {meta.description}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => toggleFeature(key)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed ${
                    requiresAccount
                      ? "bg-etaam-amber-light text-etaam-amber border-etaam-amber/30"
                      : "bg-etaam-light text-etaam-primary border-etaam-primary/25"
                  }`}
                >
                  {requiresAccount ? (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      <span>يتطلب حساب</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="h-3.5 w-3.5" />
                      <span>بدون حساب</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Customer Support Controls */}
      <div className="etaam-card p-6 sm:p-7 space-y-5">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-etaam-light text-etaam-primary flex items-center justify-center shrink-0">
            <MessageCircle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-base text-etaam-ink">
              إعدادات خدمة العملاء (المحادثة الفورية)
            </h3>
            <p className="text-xs text-etaam-ink-muted mt-1">
              تحكّم في تفعيل أو إيقاف خدمة العملاء داخل التطبيق، وحد الرسائل المسموح بها للمستخدمين غير المسجلين (يُقاس برقم الجهاز الفريد hw_).
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <label className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-etaam-border bg-etaam-surface cursor-pointer">
            <div>
              <p className="text-sm font-bold text-etaam-ink">
                تفعيل خدمة العملاء في التطبيق
              </p>
              <p className="text-xs text-etaam-ink-muted mt-0.5">
                عند الإيقاف، لن يتمكن المستخدمون من إرسال رسائل جديدة وتظهر لهم رسالة التوقف المؤقت.
              </p>
            </div>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={supportSettings.enabled}
              onChange={(e) =>
                setSupportSettings((prev) => ({
                  ...prev,
                  enabled: e.target.checked,
                }))
              }
              className="h-5 w-5 accent-etaam-primary rounded"
            />
          </label>

          <label className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-etaam-border bg-etaam-surface cursor-pointer">
            <div>
              <p className="text-sm font-bold text-etaam-ink">
                السماح للزوار (بدون حساب) بالتواصل مع الدعم
              </p>
              <p className="text-xs text-etaam-ink-muted mt-0.5">
                عند التعطيل، يُطلب من الزائر تسجيل الدخول قبل إرسال أي رسالة لخدمة العملاء.
              </p>
            </div>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={supportSettings.allowGuestMessages}
              onChange={(e) =>
                setSupportSettings((prev) => ({
                  ...prev,
                  allowGuestMessages: e.target.checked,
                }))
              }
              className="h-5 w-5 accent-etaam-primary rounded"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-etaam-ink-muted mb-1.5">
              الحد الأقصى لرسائل الزائر غير المسجّل (0 = غير محدود)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              disabled={!canEdit || !supportSettings.allowGuestMessages}
              value={supportSettings.guestMessageLimit}
              onChange={(e) =>
                setSupportSettings((prev) => ({
                  ...prev,
                  guestMessageLimit: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="etaam-input disabled:opacity-50"
            />
            <p className="text-[11px] text-etaam-ink-muted mt-1">
              مثال: 3 أو 5 رسائل، بعدها يُطلب من الزائر إنشاء حساب مجاني للمتابعة.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-etaam-ink-muted mb-1.5">
            رسالة الترحيب التلقائية في شاشة خدمة العملاء
          </label>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={supportSettings.welcomeMessageAr}
            onChange={(e) =>
              setSupportSettings((prev) => ({
                ...prev,
                welcomeMessageAr: e.target.value,
              }))
            }
            className="etaam-input leading-relaxed"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-etaam-ink-muted mb-1.5">
            رسالة التوقف المؤقت (تظهر عند إيقاف خدمة العملاء)
          </label>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={supportSettings.disabledMessageAr}
            onChange={(e) =>
              setSupportSettings((prev) => ({
                ...prev,
                disabledMessageAr: e.target.value,
              }))
            }
            className="etaam-input leading-relaxed"
          />
        </div>
      </div>

      <div>
        <button
          type="submit"
          disabled={busy || !canEdit}
          className="etaam-btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Save className="h-4 w-4" />
          <span>{busy ? "جاري الحفظ..." : "حفظ جميع الإعدادات والصلاحيات"}</span>
        </button>
      </div>
    </form>
  );
}
