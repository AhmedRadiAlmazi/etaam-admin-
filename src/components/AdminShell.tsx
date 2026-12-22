"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { motion } from "framer-motion";
import { adminFetch } from "@/lib/utils/admin-fetch";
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
  Globe,
  Flame,
  Store,
  ClipboardList,
  Headphones,
  Timer,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { EtaamLogo } from "./EtaamLogo";
import { ThemeToggle } from "./ThemeProvider";

const OPERATIONS_NAV = [
  { href: "/dashboard", label: "لوحة الإحصائيات", icon: LayoutDashboard },
  { href: "/analytics", label: "الخريطة الحرارية", icon: Flame },
  { href: "/bins", label: "الحاويات والخريطة", icon: MapPin },
  { href: "/food", label: "إعلانات الطعام", icon: UtensilsCrossed },
  { href: "/partners", label: "الشركاء والمطاعم", icon: Store },
  { href: "/ratings", label: "التقييمات والناشرون", icon: Star },
];

const GOVERNANCE_NAV = [
  { href: "/support", label: "خدمة العملاء", icon: Headphones },
  { href: "/reports", label: "البلاغات والسلامة", icon: Flag },
  { href: "/expiration", label: "صلاحية الطعام", icon: Timer },
  { href: "/categories", label: "التصنيفات", icon: Tags },
  { href: "/notifications", label: "الإشعارات", icon: Bell },
  { href: "/banners", label: "البنرات", icon: Megaphone },
  { href: "/users", label: "المستخدمون", icon: Users },
  { href: "/audit", label: "سجل التدقيق", icon: ClipboardList },
  { href: "/security", label: "الأمان", icon: ShieldCheck },
  { href: "/settings", label: "الإعدادات", icon: Settings },
];

const DOCK_ITEMS = [
  { href: "/dashboard", label: "الرئيسية", icon: LayoutDashboard },
  { href: "/analytics", label: "الأثر", icon: Flame },
  { href: "/food", label: "الإعلانات", icon: UtensilsCrossed },
  { href: "/bins", label: "الحاويات", icon: MapPin },
];

const SEEN_COUNTS_STORAGE_KEY = "etaam_admin_seen_counts_v1";
const RAIL_STORAGE_KEY = "etaam-sidebar-rail";

interface SidebarBadgesResponse {
  persistent: Record<string, number>;
  totals: Record<string, number>;
}

function getArabicToday(): string {
  try {
    return new Intl.DateTimeFormat("ar-YE", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(new Date());
  } catch {
    return "";
  }
}

export function AdminLayoutShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAdminAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isRail, setIsRail] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");
  const [todayLabel, setTodayLabel] = useState("");
  const [persistentBadges, setPersistentBadges] = useState<Record<string, number>>({});
  const [activityTotals, setActivityTotals] = useState<Record<string, number>>({});
  const [seenTotals, setSeenTotals] = useState<Record<string, number>>({});

  useEffect(() => {
    setTodayLabel(getArabicToday());
    try {
      const saved = localStorage.getItem(RAIL_STORAGE_KEY) === "1";
      setIsRail(saved);
      document.documentElement.classList.toggle("is-rail", saved);
    } catch {
      // ignore storage issues
    }
  }, []);

  // Keyboard shortcuts: Cmd/Ctrl+K for quick jump, N for new bin
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
      } else if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.toLowerCase() === "n"
      ) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        if (
          tag === "input" ||
          tag === "textarea" ||
          tag === "select" ||
          target?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        router.push("/bins");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router]);

  const toggleRail = useCallback(() => {
    setIsRail((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(RAIL_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage issues
      }
      document.documentElement.classList.toggle("is-rail", next);
      return next;
    });
  }, []);

  const persistSeenTotals = useCallback((next: Record<string, number>) => {
    setSeenTotals(next);
    try {
      localStorage.setItem(SEEN_COUNTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const fetchBadges = useCallback(async () => {
    if (!user) return;
    try {
      const data = await adminFetch<SidebarBadgesResponse>("/api/sidebar-badges");
      if (data?.persistent) setPersistentBadges(data.persistent);
      if (data?.totals) {
        setActivityTotals(data.totals);
        setSeenTotals((prev) => {
          let stored: Record<string, number> = prev;
          if (Object.keys(stored).length === 0) {
            try {
              const raw = localStorage.getItem(SEEN_COUNTS_STORAGE_KEY);
              if (raw) stored = JSON.parse(raw) as Record<string, number>;
            } catch {
              stored = {};
            }
          }
          if (Object.keys(stored).length === 0) {
            try {
              localStorage.setItem(
                SEEN_COUNTS_STORAGE_KEY,
                JSON.stringify(data.totals)
              );
            } catch {
              // ignore
            }
            return data.totals;
          }
          if (pathname && typeof data.totals[pathname] === "number") {
            const updated = { ...stored, [pathname]: data.totals[pathname] };
            try {
              localStorage.setItem(
                SEEN_COUNTS_STORAGE_KEY,
                JSON.stringify(updated)
              );
            } catch {
              // ignore
            }
            return updated;
          }
          return stored;
        });
      }
    } catch {
      // silent background polling
    }
  }, [user, pathname]);

  useEffect(() => {
    if (!user) return;
    fetchBadges();
    const timer = setInterval(fetchBadges, 8000);
    return () => clearInterval(timer);
  }, [user, fetchBadges]);

  useEffect(() => {
    if (!pathname) return;
    const currentTotal = activityTotals[pathname];
    if (typeof currentTotal === "number" && seenTotals[pathname] !== currentTotal) {
      persistSeenTotals({ ...seenTotals, [pathname]: currentTotal });
    }
  }, [pathname, activityTotals, seenTotals, persistSeenTotals]);

  const badgeCountByHref = useMemo(() => {
    const map: Record<string, number> = {};
    for (const [href, count] of Object.entries(persistentBadges)) {
      if (count > 0) map[href] = count;
    }
    for (const [href, total] of Object.entries(activityTotals)) {
      if (href === pathname) continue;
      const seen = seenTotals[href];
      if (typeof seen === "number" && total > seen) {
        map[href] = (map[href] ?? 0) + (total - seen);
      }
    }
    return map;
  }, [persistentBadges, activityTotals, seenTotals, pathname]);

  const totalAlerts = useMemo(
    () => Object.values(badgeCountByHref).reduce((acc, n) => acc + n, 0),
    [badgeCountByHref]
  );

  const allNavItems = useMemo(
    () => [...OPERATIONS_NAV, ...GOVERNANCE_NAV],
    []
  );

  const currentPageLabel = useMemo(() => {
    const found = allNavItems.find((item) => item.href === pathname);
    return found?.label ?? "نظرة عامة";
  }, [allNavItems, pathname]);

  const filteredQuickItems = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return allNavItems;
    return allNavItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.href.toLowerCase().includes(q)
    );
  }, [allNavItems, quickQuery]);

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

  const renderNavGroup = (
    items: typeof OPERATIONS_NAV,
    collapsed: boolean,
    sectionLabel?: string
  ) => (
    <div className="space-y-1">
      {sectionLabel && !collapsed ? (
        <p className="etaam-section-label px-3 pb-1.5">{sectionLabel}</p>
      ) : null}
      {items.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href;
        const badgeCount = badgeCountByHref[item.href] ?? 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            title={collapsed ? item.label : undefined}
            onClick={() => setMobileOpen(false)}
            className={`group relative flex items-center ${
              collapsed ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2.5"
            } rounded-xl text-[13.5px] font-semibold transition-colors duration-150 ${
              active
                ? "text-white"
                : "text-etaam-ink-muted hover:bg-etaam-soft hover:text-etaam-ink"
            }`}
          >
            {active ? (
              <motion.span
                layoutId={collapsed ? "etaamRailActive" : "etaamSidebarActive"}
                className="absolute inset-0 rounded-xl etaam-nav-active"
                transition={{ type: "spring", stiffness: 400, damping: 34 }}
              />
            ) : null}
            <Icon
              className={`relative z-10 h-[18px] w-[18px] shrink-0 transition-colors ${
                active
                  ? "text-white"
                  : "text-etaam-ink-muted group-hover:text-etaam-ink"
              }`}
            />
            {!collapsed ? (
              <span className="relative z-10 flex-1 truncate">{item.label}</span>
            ) : null}
            {badgeCount > 0 ? (
              collapsed ? (
                <span className="absolute top-1.5 left-2 z-20 h-2 w-2 rounded-full bg-etaam-primary ring-2 ring-etaam-side" />
              ) : (
                <span
                  className={`relative z-10 min-w-[22px] h-5 px-1.5 rounded-full text-[10.5px] font-extrabold flex items-center justify-center tabular-nums ${
                    active
                      ? "bg-white/25 text-white"
                      : "bg-etaam-soft text-etaam-ink-2 border border-etaam-border"
                  }`}
                >
                  {badgeCount > 99 ? "99+" : badgeCount}
                </span>
              )
            ) : null}
          </Link>
        );
      })}
    </div>
  );

  const renderSidebarContent = (collapsed: boolean, showRailToggle: boolean) => (
    <div className="flex flex-col h-full bg-etaam-side">
      {/* Brand Header */}
      <div
        className={`flex items-center ${
          collapsed
            ? "flex-col gap-3 px-2 py-4 justify-center"
            : "px-4 pt-5 pb-4 justify-between gap-2"
        }`}
      >
        <Link
          href="/dashboard"
          onClick={() => setMobileOpen(false)}
          className="min-w-0"
          title="إطعام"
        >
          <EtaamLogo
            size={collapsed ? 36 : 38}
            showWordmark={!collapsed}
            subtitle={collapsed ? undefined : "منصة حفظ النعمة"}
          />
        </Link>
        {showRailToggle ? (
          <button
            type="button"
            onClick={toggleRail}
            aria-label={collapsed ? "توسيع القائمة الجانبية" : "طي القائمة الجانبية"}
            title={collapsed ? "توسيع القائمة الجانبية" : "طي القائمة الجانبية"}
            className="h-8 w-8 flex items-center justify-center rounded-lg border border-etaam-border bg-etaam-surface text-etaam-ink-muted hover:text-etaam-ink hover:bg-etaam-soft transition-all shrink-0"
          >
            {collapsed ? (
              <PanelRightOpen className="h-4 w-4" />
            ) : (
              <PanelRightClose className="h-4 w-4" />
            )}
          </button>
        ) : null}
      </div>

      {/* Ignara-style "+ New" Pill Action Button */}
      <div className={collapsed ? "px-3 pb-3" : "px-3.5 pb-4"}>
        <Link
          href="/bins"
          onClick={() => setMobileOpen(false)}
          title="إضافة حاوية جديدة"
          className={`flex items-center ${
            collapsed ? "justify-center h-10 w-full" : "justify-between px-3.5 h-10"
          } rounded-xl border border-etaam-border-2 bg-etaam-surface hover:bg-etaam-soft text-etaam-ink text-xs font-bold transition-all`}
        >
          <span className="inline-flex items-center gap-2">
            <Plus className="h-4 w-4 text-etaam-primary" />
            {!collapsed ? <span>إضافة جديد</span> : null}
          </span>
          {!collapsed ? (
            <kbd className="text-[10px] font-bold text-etaam-ink-muted bg-etaam-canvas border border-etaam-border rounded-md px-1.5 py-0.5">
              N
            </kbd>
          ) : null}
        </Link>
      </div>

      {/* Navigation Sections */}
      <nav className={`flex-1 ${collapsed ? "px-2.5" : "px-3.5"} space-y-5 overflow-y-auto pb-4`}>
        {renderNavGroup(OPERATIONS_NAV, collapsed, "العمليات")}
        <div className="border-t border-etaam-border pt-4">
          {renderNavGroup(GOVERNANCE_NAV, collapsed, "الحوكمة والأمان")}
        </div>
      </nav>

      {/* Bottom Footer Actions */}
      <div className={`${collapsed ? "px-2.5 py-3" : "px-3.5 py-3.5"} border-t border-etaam-border space-y-2`}>
        <Link
          href="/"
          title="عرض الموقع التعريفي"
          onClick={() => setMobileOpen(false)}
          className={`flex items-center ${
            collapsed ? "justify-center p-2" : "gap-2.5 px-3 py-2"
          } rounded-xl text-xs font-semibold text-etaam-ink-muted hover:text-etaam-ink hover:bg-etaam-soft transition-colors`}
        >
          <Globe className="h-4 w-4 shrink-0" />
          {!collapsed ? <span>الموقع التعريفي</span> : null}
        </Link>

        {user ? (
          <button
            type="button"
            onClick={handleSignOut}
            title="تسجيل الخروج"
            className={`w-full flex items-center ${
              collapsed ? "justify-center p-2" : "gap-2.5 px-3 py-2"
            } rounded-xl text-xs font-semibold text-etaam-danger hover:bg-etaam-danger-light transition-colors`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed ? <span>تسجيل الخروج</span> : null}
          </button>
        ) : (
          <Link
            href="/login"
            title="تسجيل دخول المديرين"
            className={`etaam-btn-primary text-xs ${
              collapsed ? "p-2 w-full" : "w-full py-2"
            }`}
          >
            <LogIn className="h-4 w-4" />
            {!collapsed ? <span>تسجيل الدخول</span> : null}
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] flex bg-etaam-canvas text-etaam-ink">
      {/* Desktop Matte Charcoal/Stone Sidebar Rail */}
      <aside className="hidden lg:flex lg:flex-col etaam-rail-aside shrink-0 bg-etaam-side border-l border-etaam-border sticky top-0 h-[100dvh] overflow-hidden z-20">
        {renderSidebarContent(isRail, true)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-[272px] max-w-[85vw] bg-etaam-side h-full shadow-etaam-lg z-10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="إغلاق القائمة"
              className="absolute left-3 top-4 p-2 rounded-xl text-etaam-ink-muted hover:bg-etaam-soft z-20"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarContent(false, false)}
          </aside>
        </div>
      ) : null}

      {/* Quick Jump Search Palette (Cmd+K) */}
      {searchOpen ? (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="etaam-console-panel w-full max-w-lg overflow-hidden shadow-etaam-lg"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-etaam-border">
              <Search className="h-4 w-4 text-etaam-ink-muted shrink-0" />
              <input
                autoFocus
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="انتقل سريعاً إلى أي قسم..."
                className="flex-1 bg-transparent text-sm text-etaam-ink placeholder:text-etaam-ink-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="text-[11px] font-bold text-etaam-ink-muted bg-etaam-soft px-2 py-1 rounded-lg"
              >
                ESC
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2 space-y-0.5">
              {filteredQuickItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setQuickQuery("");
                      router.push(item.href);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-etaam-ink-2 hover:bg-etaam-soft hover:text-etaam-ink transition-colors text-right"
                  >
                    <Icon className="h-4 w-4 text-etaam-primary shrink-0" />
                    <span className="flex-1">{item.label}</span>
                    <span className="text-[11px] font-mono text-etaam-ink-muted">
                      {item.href}
                    </span>
                  </button>
                );
              })}
              {filteredQuickItems.length === 0 ? (
                <p className="text-center text-xs text-etaam-ink-muted py-6">
                  لا توجد نتائج مطابقة
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* Mobile Topbar — Exact Ignara Layout with Official Etaam Logo */}
        <header className="lg:hidden sticky top-0 z-30 h-[62px] px-4 flex items-center justify-between gap-2 bg-etaam-canvas/95 backdrop-blur-md">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <EtaamLogo size={36} showWordmark={false} />
            <span className="font-display text-[17px] font-bold text-etaam-ink truncate">
              {currentPageLabel}
            </span>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="بحث سريع"
              className="h-9 w-9 shrink-0 rounded-xl bg-etaam-surface border border-etaam-border text-etaam-ink-2 hover:text-etaam-ink flex items-center justify-center active:scale-95 transition-all"
            >
              <Search className="h-[17px] w-[17px]" />
            </button>

            <ThemeToggle compact />

            <Link
              href="/reports"
              aria-label="البلاغات والتنبيهات"
              className="relative h-9 w-9 shrink-0 rounded-xl bg-etaam-surface border border-etaam-border text-etaam-ink-2 hover:text-etaam-ink flex items-center justify-center active:scale-95 transition-all"
            >
              <Bell className="h-[17px] w-[17px]" />
              {totalAlerts > 0 ? (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-etaam-primary text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-etaam-canvas tabular-nums">
                  {totalAlerts > 99 ? "99+" : totalAlerts}
                </span>
              ) : null}
            </Link>

            <Link
              href="/settings"
              aria-label="حساب المدير"
              className="relative h-9 w-9 shrink-0 rounded-full bg-[#e8b8a2] text-[#1d1e21] flex items-center justify-center text-xs font-extrabold"
            >
              {initials}
              <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-etaam-good ring-2 ring-etaam-canvas" />
            </Link>
          </div>
        </header>

        {/* Desktop Top Header Bar */}
        <header className="hidden lg:flex sticky top-0 z-30 h-[66px] px-9 items-center justify-between gap-3 bg-etaam-canvas/90 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full max-w-[380px] h-10 px-3.5 rounded-full bg-etaam-surface border border-etaam-border hover:border-etaam-border-2 flex items-center gap-2.5 text-xs text-etaam-ink-muted transition-colors"
          >
            <Search className="h-4 w-4 shrink-0" />
            <span className="flex-1 text-right truncate">
              ابحث في الحاويات، الإعلانات، البلاغات...
            </span>
            <kbd className="inline-flex text-[10px] font-bold bg-etaam-soft border border-etaam-border rounded-md px-1.5 py-0.5 text-etaam-ink-muted">
              ⌘K
            </kbd>
          </button>

          <div className="flex items-center gap-2.5 shrink-0">
            {todayLabel ? (
              <span className="hidden xl:inline-flex items-center gap-2 text-xs font-semibold text-etaam-ink-2 px-3 py-1.5">
                <span className="h-2 w-2 rounded-full bg-etaam-primary" />
                <span>{todayLabel}</span>
              </span>
            ) : null}

            <ThemeToggle compact />

            <Link
              href="/reports"
              title="البلاغات والتنبيهات"
              className="relative h-9 w-9 rounded-xl bg-etaam-surface border border-etaam-border hover:bg-etaam-soft flex items-center justify-center text-etaam-ink-2 transition-colors"
            >
              <Bell className="h-4 w-4" />
              {totalAlerts > 0 ? (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-etaam-primary text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-etaam-canvas tabular-nums">
                  {totalAlerts > 99 ? "99+" : totalAlerts}
                </span>
              ) : null}
            </Link>

            {user ? (
              <Link
                href="/settings"
                className="flex items-center gap-2.5 pl-3 pr-1.5 py-1 rounded-full bg-etaam-surface border border-etaam-border hover:bg-etaam-soft transition-colors"
              >
                <div className="relative h-7 w-7 rounded-full bg-[#e8b8a2] text-[#1d1e21] flex items-center justify-center text-xs font-extrabold shrink-0">
                  {initials}
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-etaam-good ring-2 ring-etaam-surface" />
                </div>
                <div className="leading-tight min-w-0 max-w-[150px]">
                  <p className="text-xs font-bold text-etaam-ink truncate">
                    مدير إطعام
                  </p>
                  <p className="text-[10px] text-etaam-ink-muted truncate">
                    {user.email}
                  </p>
                </div>
              </Link>
            ) : null}
          </div>
        </header>

        <main className="flex-1 px-4 pt-2 pb-28 sm:px-7 lg:px-9 lg:py-6 lg:pb-12">
          <div className="max-w-[1440px] mx-auto">{children}</div>
        </main>

        {/* Mobile Bottom Floating Pill Bar — Exact Ignara Layout: 5 Equal Labeled Items + "More" */}
        <nav
          aria-label="التنقل السريع"
          className="lg:hidden fixed inset-x-3 bottom-3 z-30"
        >
          <div className="rounded-[22px] bg-etaam-side/95 backdrop-blur-xl border border-etaam-border shadow-etaam-lg p-1.5 grid grid-cols-5 gap-1">
            {DOCK_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-[16px] text-[10.5px] font-bold transition-all ${
                    active
                      ? "bg-etaam-primary text-[#1d1e21] shadow-sm"
                      : "text-etaam-ink-muted hover:text-etaam-ink"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  <span className="truncate max-w-full leading-none">
                    {item.label}
                  </span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="relative flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-[16px] text-[10.5px] font-bold text-etaam-ink-muted hover:text-etaam-ink transition-all"
            >
              <Menu className="h-[18px] w-[18px] shrink-0" />
              <span className="truncate max-w-full leading-none">المزيد</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
