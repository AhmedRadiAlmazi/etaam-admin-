"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Info,
  ShieldAlert,
  X,
  XCircle,
} from "lucide-react";

export interface ConfirmOptions {
  title: string;
  description: string;
  note?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "primary";
}

type ToastTone = "success" | "error" | "info";

interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
}

interface AdminFeedbackContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  toast: {
    success: (title: string, description?: string) => void;
    error: (title: string, description?: string) => void;
    info: (title: string, description?: string) => void;
  };
}

const AdminFeedbackContext = createContext<AdminFeedbackContextValue | null>(
  null
);

export function AdminFeedbackProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastIdRef = useRef(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  const closeConfirm = useCallback((result: boolean) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setConfirmState(null);
    if (resolve) resolve(result);
  }, []);

  useEffect(() => {
    if (!confirmState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeConfirm(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmState, closeConfirm]);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setConfirmState(options);
    });
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (tone: ToastTone, title: string, description?: string) => {
      const id = ++toastIdRef.current;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4600);
    },
    []
  );

  const value: AdminFeedbackContextValue = {
    confirm,
    toast: {
      success: (title, description) => pushToast("success", title, description),
      error: (title, description) => pushToast("error", title, description),
      info: (title, description) => pushToast("info", title, description),
    },
  };

  const tone = confirmState?.tone ?? "danger";

  return (
    <AdminFeedbackContext.Provider value={value}>
      {children}

      {mounted
        ? createPortal(
            <>
              {/* Floating Animated Toast Stack (Top-Left for RTL) */}
              <div
                dir="rtl"
                className="fixed top-5 left-5 z-[220] flex flex-col gap-3 w-[min(92vw,390px)] pointer-events-none"
              >
                <AnimatePresence initial={false}>
                  {toasts.map((t) => {
                    const styles =
                      t.tone === "success"
                        ? {
                            ring: "border-emerald-500/30 bg-etaam-surface/95",
                            iconBg: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
                            bar: "bg-emerald-500",
                            Icon: CheckCircle2,
                          }
                        : t.tone === "error"
                          ? {
                              ring: "border-rose-500/35 bg-etaam-surface/95",
                              iconBg: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
                              bar: "bg-rose-500",
                              Icon: XCircle,
                            }
                          : {
                              ring: "border-sky-500/30 bg-etaam-surface/95",
                              iconBg: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
                              bar: "bg-sky-500",
                              Icon: Info,
                            };

                    const Icon = styles.Icon;
                    return (
                      <motion.div
                        key={t.id}
                        layout
                        initial={{ opacity: 0, x: -32, scale: 0.94 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={{ opacity: 0, x: -24, scale: 0.94 }}
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 30,
                        }}
                        className={`pointer-events-auto relative overflow-hidden rounded-2xl border ${styles.ring} backdrop-blur-xl shadow-2xl p-4`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="relative shrink-0">
                            <img
                              src="/etaam-logo.svg"
                              alt="إطعام"
                              className="h-10 w-10 rounded-full object-cover border border-etaam-border shadow-xs"
                            />
                            <span
                              className={`absolute -bottom-1 -left-1 h-5 w-5 rounded-full flex items-center justify-center ring-2 ring-etaam-surface ${styles.iconBg}`}
                            >
                              <Icon className="h-3 w-3" />
                            </span>
                          </div>
                          <div className="min-w-0 flex-1 pt-0.5">
                            <p className="text-sm font-bold text-etaam-ink leading-snug">
                              {t.title}
                            </p>
                            {t.description ? (
                              <p className="text-xs text-etaam-ink-muted mt-1 leading-relaxed">
                                {t.description}
                              </p>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            onClick={() => dismissToast(t.id)}
                            aria-label="إغلاق الإشعار"
                            className="p-1 rounded-lg text-etaam-ink-muted hover:text-etaam-ink hover:bg-etaam-soft shrink-0"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <motion.div
                          initial={{ scaleX: 1 }}
                          animate={{ scaleX: 0 }}
                          transition={{ duration: 4.5, ease: "linear" }}
                          style={{ transformOrigin: "right" }}
                          className={`absolute bottom-0 inset-x-0 h-1 ${styles.bar} opacity-80`}
                        />
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>

              {/* Animated Confirm Dialog */}
              <AnimatePresence>
                {confirmState ? (
                  <motion.div
                    dir="rtl"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="fixed inset-0 z-[210] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
                    onClick={() => closeConfirm(false)}
                  >
                    <motion.div
                      initial={{ opacity: 0, scale: 0.92, y: 14 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.94, y: 8 }}
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 30,
                      }}
                      className="w-full max-w-md rounded-3xl border border-etaam-border bg-etaam-surface shadow-2xl overflow-hidden"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="p-6 text-center space-y-4">
                        <div className="flex justify-center">
                          <div
                            className={`h-16 w-16 rounded-2xl flex items-center justify-center shadow-sm ${
                              tone === "danger"
                                ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 ring-8 ring-rose-500/10"
                                : tone === "warning"
                                  ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 ring-8 ring-amber-500/10"
                                  : "bg-etaam-light text-etaam-primary ring-8 ring-etaam-primary/10"
                            }`}
                          >
                            {tone === "danger" ? (
                              <ShieldAlert className="h-8 w-8" />
                            ) : tone === "warning" ? (
                              <AlertTriangle className="h-8 w-8" />
                            ) : (
                              <BellRing className="h-8 w-8" />
                            )}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <h3 className="font-display font-black text-lg text-etaam-ink">
                            {confirmState.title}
                          </h3>
                          <p className="text-sm text-etaam-ink-muted leading-relaxed">
                            {confirmState.description}
                          </p>
                        </div>

                        {confirmState.note ? (
                          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-start gap-2 text-right">
                            <BellRing className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-300" />
                            <span className="leading-relaxed">
                              {confirmState.note}
                            </span>
                          </div>
                        ) : null}
                      </div>

                      <div className="px-6 py-4 bg-etaam-canvas/60 border-t border-etaam-border flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => closeConfirm(true)}
                          className={`flex-1 py-2.5 px-4 rounded-xl text-sm font-bold text-white transition-all active:scale-[0.98] shadow-md ${
                            tone === "danger"
                              ? "bg-gradient-to-l from-rose-600 to-red-600 hover:brightness-110"
                              : tone === "warning"
                                ? "bg-gradient-to-l from-amber-500 to-orange-600 hover:brightness-110"
                                : "etaam-btn-primary"
                          }`}
                        >
                          {confirmState.confirmLabel ?? "تأكيد"}
                        </button>
                        <button
                          type="button"
                          onClick={() => closeConfirm(false)}
                          className="flex-1 py-2.5 px-4 rounded-xl text-sm font-bold border border-etaam-border bg-etaam-surface text-etaam-ink hover:bg-etaam-soft transition-all active:scale-[0.98]"
                        >
                          {confirmState.cancelLabel ?? "إلغاء"}
                        </button>
                      </div>
                    </motion.div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </>,
            document.body
          )
        : null}
    </AdminFeedbackContext.Provider>
  );
}

export function useAdminFeedback(): AdminFeedbackContextValue {
  const ctx = useContext(AdminFeedbackContext);
  if (!ctx) {
    throw new Error(
      "useAdminFeedback must be used within AdminFeedbackProvider"
    );
  }
  return ctx;
}
