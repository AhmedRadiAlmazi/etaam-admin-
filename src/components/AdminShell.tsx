"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  MapPin,
  UtensilsCrossed,
  Star,
  Tags,
  Flag,
  Bell,
  Megaphone,
  Users,
  Settings,
  LogIn,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Globe,
  Flame,
  Store,
  ClipboardList,
} from "lucide-react";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { EtaamLogo } from "./EtaamLogo";
import { ThemeToggle } from "./ThemeProvider";

const OPERATIONS_NAV = [
  { href: "/dashboard", label: "لوحة الإحصائيات", icon: LayoutDashboard },
  { href: "/analytics", label: "الخريطة الحرارية والتقارير", icon: Flame },
  { href: "/bins", label: "الحاويات والخريطة", icon: MapPin },
  { href: "/food", label: "إعلانات الطعام", icon: UtensilsCrossed },
  { href: "/partners", label: "الشركاء والمطاعم", icon: Store },
  { href: "/ratings", label: "التقييمات والناشرون", icon: Star },
];

const GOVERNANCE_NAV = [
  { href: "/categories", label: "تصنيفات الطعام", icon: Tags },
  { href: "/reports", label: "البلاغات والسلامة", icon: Flag },
  { href: "/notifications", label: "إدارة الإشعارات", icon: Bell },
  { href: "/banners", label: "البنرات والإعلانات", icon: Megaphone },
  { href: "/users", label: "المستخدمون والإدارة", icon: Users },
  { href: "/audit", label: "سجل التدقيق", icon: ClipboardList },
  { href: "/settings", label: "إعدادات التطبيق", icon: Settings },
];

const DOCK_ITEMS = [
  { href: "/dashboard", label: "الرئيسية", icon: LayoutDashboard },
  { href: "/bins", label: "الحاويات", icon: MapPin },
  { href: "/food", label: "الإعلانات", icon: UtensilsCrossed },
  { href: "/reports", label: "البلاغات", icon: Flag },
  { href: "/notifications", label: "الإشعارات", icon: Bell },
];

export function AdminShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAdminAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleSignOut() {
    await fetch("/api/auth/session", { method: "DELETE" });
    const auth = getFirebaseClientAuth();
    if (auth) {
      await signOut(auth);
    }
    router.push("/login");
    router.refresh();
  }

  const initials = (user?.email?.charAt(0) || "إ").toUpperCase();

  const renderNavGroup = (items: typeof OPERATIONS_NAV) => (
    <div className="space-y-1.5">
      {items.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={`group relative flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all duration-200 ${
              active
                ? "text-white"
                : "text-etaam-ink-muted hover:bg-etaam-soft hover:text-etaam-ink"
            }`}
          >
            {active ? (
              <motion.span
                layoutId="adminSidebarActivePill"
                transition={{ type: "spring", stiffness: 380, damping: 32 }}
                className="absolute inset-0 rounded-2xl etaam-nav-active -z-0"
              />
            ) : null}
            <Icon
              className={`relative z-10 h-[18px] w-[18px] transition-colors ${
                active
                  ? "text-white"
                  : "text-etaam-ink-muted/85 group-hover:text-etaam-primary"
              }`}
            />
            <span className="relative z-10">{item.label}</span>
          </Link>
        );
      })}
    </div>
  );

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-6 border-b border-etaam-border/70">
        <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
          <EtaamLogo size={42} subtitle="مركز العمليات والإدارة" />
        </Link>
      </div>

      <nav className="flex-1 p-4 space-y-5 overflow-y-auto">
        {renderNavGroup(OPERATIONS_NAV)}
        <div className="border-t border-etaam-border/80 pt-4">
          {renderNavGroup(GOVERNANCE_NAV)}
        </div>
        <div className="border-t border-etaam-border/80 pt-4">
          <Link
            href="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-bold text-etaam-primary bg-etaam-light hover:brightness-95 transition-all duration-200"
          >
            <Globe className="h-4 w-4 shrink-0" />
            <span>عرض الموقع التعريفي</span>
          </Link>
        </div>
      </nav>

      <div className="p-4 border-t border-etaam-border/70 bg-etaam-canvas/50 space-y-3">
        <ThemeToggle />

        {user ? (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center gap-3 px-1.5">
              <div className="h-9 w-9 rounded-full bg-gradient-to-br from-orange-500 to-indigo-700 text-white flex items-center justify-center text-sm font-bold shrink-0 shadow-sm">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 text-xs font-bold text-etaam-ink">
                  <ShieldCheck className="h-3.5 w-3.5 text-etaam-primary shrink-0" />
                  <span>جلسة مدير مفعّلة</span>
                </div>
                <p
                  className="text-xs text-etaam-ink-muted truncate"
                  title={user.email ?? ""}
                >
                  {user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-2 text-xs font-bold text-etaam-danger bg-etaam-surface border border-etaam-border hover:bg-etaam-danger-light rounded-xl px-3 py-2 transition-all duration-200 active:scale-[0.98]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            className="etaam-btn-primary w-full text-xs py-2.5"
          >
            <LogIn className="h-4 w-4" />
            <span>تسجيل دخول المديرين</span>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] flex bg-etaam-canvas text-etaam-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-[276px] shrink-0 bg-etaam-surface border-l border-etaam-border sticky top-0 h-[100dvh]">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-[284px] max-w-[85vw] bg-etaam-surface h-full shadow-etaam-lg z-10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="إغلاق القائمة"
              className="absolute left-3 top-4 p-2 rounded-xl text-etaam-ink-muted hover:bg-etaam-soft"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* Mobile Topbar */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 etaam-glass border-b border-etaam-border">
          <EtaamLogo size={34} />
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="فتح القائمة"
              className="p-2.5 rounded-xl border border-etaam-border bg-etaam-surface text-etaam-ink hover:bg-etaam-soft"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </header>

        <main className="flex-1 px-5 py-7 sm:px-8 lg:px-10 lg:py-9 pb-28">
          <div className="max-w-[1320px] mx-auto etaam-enter">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
              <div>
                <h1 className="font-display text-2xl sm:text-[30px] font-black text-etaam-ink tracking-tight leading-snug">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="text-sm text-etaam-ink-muted mt-1.5 max-w-2xl leading-relaxed">
                    {subtitle}
                  </p>
                ) : null}
              </div>
              {actions ? (
                <div className="flex items-center gap-2.5 shrink-0">
                  {actions}
                </div>
              ) : null}
            </div>

            {children}
          </div>
        </main>

        {/* Floating Quick Actions Dock (Matching Approved Concept) */}
        <div className="fixed bottom-4 left-1/2 lg:left-[calc(50%-138px)] -translate-x-1/2 z-30">
          <div className="etaam-glass rounded-2xl px-2.5 py-2 shadow-etaam-lg flex items-center gap-1.5">
            {DOCK_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className={`relative flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all duration-200 ${
                    active
                      ? "bg-etaam-primary text-white shadow-etaam-glow"
                      : "text-etaam-ink-muted hover:text-etaam-ink hover:bg-etaam-soft"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
