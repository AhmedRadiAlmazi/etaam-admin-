"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { motion } from "framer-motion";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  HeartHandshake,
  Snowflake,
  MapPin,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import {
  getFirebaseClientAuth,
  isFirebaseClientConfigured,
} from "@/lib/firebase/client";
import { EtaamLogo } from "@/components/EtaamLogo";
import { ThemeToggle } from "@/components/ThemeProvider";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const configured = isFirebaseClientConfigured();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const auth = getFirebaseClientAuth();
    if (!auth) {
      setError("لم يتم تهيئة مفاتيح Firebase في .env.local بعد.");
      return;
    }

    setSubmitting(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const idToken = await cred.user.getIdToken();
      const sessionRes = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });

      if (!sessionRes.ok) {
        await signOut(auth).catch(() => null);
        const data = (await sessionRes.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(data.error || "هذا الحساب غير مخوّل للوصول إلى لوحة الإدارة.");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("تعذر تسجيل الدخول. تأكد من صحة البريد الإلكتروني وكلمة المرور.");
    } finally {
      setSubmitting(false);
    }
  }

  const pillars = [
    {
      icon: HeartHandshake,
      title: "كرامة بلا شروط",
      desc: "منصة مفتوحة لكل أفراد الحي لمشاركة فائض الطعام دون إثبات حاجة أو تسجيل حساب.",
    },
    {
      icon: Snowflake,
      title: "سلامة غذائية صارمة",
      desc: "تحقق آلي يمنع إيداع الأطعمة المطبوخة والألبان إلا داخل الحاويات المبردة.",
    },
    {
      icon: MapPin,
      title: "تغطية جغرافية ذكية",
      desc: "إدارة لحظية لمواقع الحاويات وبحث جغرافي دقيق ضمن النطاق المعتمد.",
    },
  ];

  return (
    <div className="min-h-[100dvh] grid grid-cols-1 lg:grid-cols-12 bg-etaam-canvas">
      {/* Right Column (RTL): Clean Authentication Surface */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-etaam-canvas">
        <div className="flex items-center justify-between gap-3">
          <Link href="/">
            <EtaamLogo size={42} subtitle="منصة حفظ النعمة والتكافل المجتمعي" />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-etaam-primary hover:opacity-85 bg-etaam-light px-3 py-2 rounded-xl transition-colors"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>الموقع</span>
            </Link>
          </div>
        </div>

        <div className="w-full max-w-md mx-auto my-10 etaam-enter">
          <div className="mb-8">
            <h1 className="text-2xl sm:text-3xl font-bold text-etaam-ink">
              تسجيل دخول الإدارة
            </h1>
            <p className="text-sm text-etaam-ink-muted mt-2 leading-relaxed">
              أدخل بيانات حساب المشرف للوصول إلى لوحة الإحصائيات وإدارة الحاويات ومعايير السلامة.
            </p>
          </div>

          {!configured ? (
            <div className="mb-5 rounded-xl bg-etaam-amber-light border border-etaam-amber/25 p-3.5 text-xs text-etaam-amber leading-relaxed">
              ملاحظة: أضف متغيرات Firebase داخل ملف <code>.env.local</code> لتفعيل تسجيل الدخول المباشر.
            </div>
          ) : null}

          {error ? (
            <div className="mb-5 rounded-xl bg-etaam-danger-light border border-etaam-danger/20 p-3.5 text-sm text-etaam-danger">
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="etaam-card p-6 sm:p-7 space-y-5">
            <div>
              <label
                htmlFor="admin-email"
                className="block text-sm font-semibold text-etaam-ink mb-2"
              >
                البريد الإلكتروني
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-etaam-ink-muted absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-email"
                  type="email"
                  dir="ltr"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="etaam-input ps-10 text-end"
                  placeholder="admin@etaam.org"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-sm font-semibold text-etaam-ink mb-2"
              >
                كلمة المرور
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-etaam-ink-muted absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="etaam-input ps-10 pe-10"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                  className="absolute end-3 top-1/2 -translate-y-1/2 p-1 text-etaam-ink-muted hover:text-etaam-ink transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="etaam-btn-primary w-full py-3"
            >
              <span>
                {submitting ? "جاري التحقق من الصلاحيات..." : "الدخول إلى لوحة الإدارة"}
              </span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-5 flex items-center justify-center gap-2 text-xs text-etaam-ink-muted">
            <ShieldCheck className="h-4 w-4 text-etaam-primary" />
            <span>مصادقة محمية عبر Firebase Auth والتحقق الخادمي من admin_users</span>
          </div>
        </div>

        <p className="text-xs text-etaam-ink-muted/80">
          إطعام — مشروع مجتمعي مفتوح لحفظ النعمة
        </p>
      </div>

      {/* Left Column (RTL): Brand Dignity & Trust Showcase */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 etaam-brand-surface relative overflow-hidden p-12 xl:p-16 flex-col justify-between text-white">
        <div className="absolute inset-0 etaam-pattern-overlay pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between">
          <EtaamLogo size={46} inverted subtitle="الإصدار 3.0 — الهوية الحصرية" />
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1.5 text-xs font-medium text-indigo-100">
            <span className="h-2 w-2 rounded-full bg-orange-400" />
            <span>بيانات حية ومباشرة</span>
          </span>
        </div>

        <div className="relative z-10 max-w-xl my-auto py-10">
          <h2 className="text-3xl xl:text-4xl font-bold leading-[1.35] text-white">
            حفظ النعمة مسؤولية،
            <br />
            <span className="text-amber-200">والمشاركة بكرامة للجميع</span>
          </h2>
          <p className="mt-5 text-base text-emerald-100/90 leading-relaxed max-w-lg">
            صُممت منصة إطعام لتصل فائض الطعام النظيف إلى مستفيدي الحي بسلاسة تامة وخصوصية كاملة، عبر شبكة حاويات منظمة ومعايير سلامة غذائية دقيقة.
          </p>

          <div className="mt-10 space-y-4">
            {pillars.map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <motion.div
                  key={pillar.title}
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    duration: 0.5,
                    delay: 0.15 + idx * 0.12,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  whileHover={{ x: -4 }}
                  className="flex items-start gap-4 rounded-2xl bg-white/[0.08] border border-white/12 p-4 backdrop-blur-md transition-colors hover:bg-white/[0.12]"
                >
                  <div className="h-10 w-10 rounded-xl bg-white/12 flex items-center justify-center shrink-0 text-amber-200">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm text-white">
                      {pillar.title}
                    </h3>
                    <p className="text-xs text-emerald-100/80 mt-1 leading-relaxed">
                      {pillar.desc}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-emerald-100/70 border-t border-white/10 pt-5">
          <span>مجاني بالكامل • بدون حجز • بدون رسوم</span>
          <span>Et&apos;aam Operations Console</span>
        </div>
      </div>
    </div>
  );
}
