"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { AnimatePresence, motion } from "framer-motion";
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
  ChevronDown,
  Sun,
  Moon,
  Monitor,
  Check,
  User as UserIcon,
  HelpCircle,
  Keyboard,
  MoreHorizontal,
} from "lucide-react";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { EtaamLogo } from "./EtaamLogo";
import { ThemeToggle, useEtaamTheme } from "./ThemeProvider";

const OPERATIONS_NAV = [
  { href: "/dashboard", label: "لوحة الإحصائيات", icon: LayoutDashboard },
  { href: "/analytics", label: "الخريطة الحرارية", icon: Flame },
  { href: "/food", label: "إعلانات الطعام", icon: UtensilsCrossed },
  { href: "/bins", label: "الحاويات والخريطة", icon: MapPin },
  { href: "/partners", label: "الشركاء والمطاعم", icon: Store },
];

const GOVERNANCE_NAV = [
  { href: "/reports", label: "البلاغات والسلامة", icon: Flag },
  { href: "/ratings", label: "التقييمات", icon: Star },
  { href: "/users", label: "المستخدمون", icon: Users },
];

const MORE_TOOLS_NAV = [
  { href: "/expiration", label: "صلاحية الطعام", icon: Timer },
  { href: "/categories", label: "التصنيفات", icon: Tags },
  { href: "/notifications", label: "الإشعارات", icon: Bell },
  { href: "/banners", label: "البنرات", icon: Megaphone },
  { href: "/audit", label: "سجل التدقيق", icon: ClipboardList },
  { href: "/security", label: "الأمان", icon: ShieldCheck },
];

const DOCK_ITEMS = [
  { href: "/dashboard", label: "الرئيسية", icon: LayoutDashboard },
  { href: "/analytics", label: "الأثر", icon: Flame },
  { href: "/food", label: "الإعلانات", icon: UtensilsCrossed },
  { href: "/bins", label: "الحاويات", icon: MapPin },
];

const ALERT_META: Record<string, { title: string; desc: string; tone: string }> = {
  "/reports": {
    title: "بلاغات تحتاج مراجعة",
    desc: "تحقق من بلاغات السلامة الغذائية وأغلق المفتوحة.",
    tone: "bg-etaam-danger-light text-etaam-danger",
  },
  "/support": {
    title: "رسائل خدمة العملاء",
    desc: "محادثات دعم مفتوحة بانتظار رد الإدارة.",
    tone: "bg-etaam-cooling-light text-etaam-cooling",
  },
  "/food": {
    title: "تحديثات إعلانات الطعام",
    desc: "إعلانات وجبات جديدة أُضيفت مؤخراً.",
    tone: "bg-etaam-light text-etaam-accent-text",
  },
  "/users": {
    title: "مستخدمون جدد",
    desc: "تم تسجيل نشاط مستخدمين جدد على المنصة.",
    tone: "bg-etaam-good-light text-etaam-good",
  },
  "/ratings": {
    title: "تقييمات جديدة",
    desc: "وصلت تقييمات جديدة على الوجبات المنشورة.",
    tone: "bg-etaam-amber-light text-etaam-amber",
  },
  "/notifications": {
    title: "سجل الإشعارات",
    desc: "تحديثات وإشعارات مرسلة للمستخدمين.",
    tone: "bg-etaam-soft text-etaam-ink-2",
  },
  "/audit": {
    title: "أحداث سجل التدقيق",
    desc: "تم تسجيل إجراءات إدارية جديدة في السجل.",
    tone: "bg-etaam-soft text-etaam-ink-2",
  },
};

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
  const { theme, setTheme } = useEtaamTheme();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [isRail, setIsRail] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");
  const [todayLabel, setTodayLabel] = useState("");
  const [persistentBadges, setPersistentBadges] = useState<Record<string, number>>({});
  const [activityTotals, setActivityTotals] = useState<Record<string, number>>({});
  const [seenTotals, setSeenTotals] = useState<Record<string, number>>({});

  const alertsRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const mobileAlertsRef = useRef<HTMLDivElement>(null);
  const mobileProfileRef = useRef<HTMLDivElement>(null);
  const routerRef = useRef(router);
  routerRef.current = router;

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

  // Close popovers on click outside
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        !alertsRef.current?.contains(target) &&
        !mobileAlertsRef.current?.contains(target)
      ) {
        setAlertsOpen(false);
      }
      if (
        !profileRef.current?.contains(target) &&
        !mobileProfileRef.current?.contains(target)
      ) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  // Keyboard shortcuts: Cmd/Ctrl+K search, N new bin, ? shortcuts, ESC close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAlertsOpen(false);
        setProfileOpen(false);
        setSearchOpen((prev) => !prev);
        return;
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
        setAlertsOpen(false);
        setProfileOpen(false);
        setShortcutsOpen(false);
        return;
      }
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
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key.toLowerCase() === "n") {
          e.preventDefault();
          routerRef.current.push("/bins");
        } else if (e.key === "?") {
          e.preventDefault();
          setShortcutsOpen((prev) => !prev);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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

  const markAllAlertsRead = useCallback(() => {
    if (Object.keys(activityTotals).length > 0) {
      persistSeenTotals({ ...activityTotals });
    }
    setPersistentBadges({});
  }, [activityTotals, persistSeenTotals]);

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

  const alertItems = useMemo(() => {
    const allLookup = [...OPERATIONS_NAV, ...GOVERNANCE_NAV, { href: "/settings", label: "الإعدادات", icon: Settings }];
    return Object.entries(badgeCountByHref)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([href, count]) => {
        const nav = allLookup.find((item) => item.href === href);
        const meta = ALERT_META[href] ?? {
          title: nav?.label ?? href,
          desc: `يوجد ${count} تحديث جديد بانتظار المراجعة.`,
          tone: "bg-etaam-soft text-etaam-ink-2",
        };
        return {
          href,
          count,
          icon: nav?.icon ?? Bell,
          ...meta,
        };
      });
  }, [badgeCountByHref]);

  const allNavItems = useMemo(
    () => [
      ...OPERATIONS_NAV,
      ...GOVERNANCE_NAV,
      ...MORE_TOOLS_NAV,
      { href: "/support", label: "خدمة العملاء", icon: Headphones },
      { href: "/settings", label: "الإعدادات", icon: Settings },
    ],
    []
  );

  // Auto-open "أدوات إضافية" when user navigates to one of its pages
  useEffect(() => {
    if (MORE_TOOLS_NAV.some((item) => item.href === pathname)) {
      setMoreOpen(true);
    }
  }, [pathname]);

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

  function applySystemTheme() {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    setTheme(prefersDark ? "dark" : "light");
    setProfileOpen(false);
  }

  async function handleSignOut() {
    setProfileOpen(false);
    await fetch("/api/auth/session", { method: "DELETE" });
    const auth = getFirebaseClientAuth();
    if (auth) {
      await signOut(auth);
    }
    router.push("/login");
    router.refresh();
  }

  const initials = (user?.email?.charAt(0) || "إ").toUpperCase();

  // Ignara-style Alerts Popover Content
  const renderAlertsPopover = () => (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.98 }}
      transition={{ duration: 0.16 }}
      className="fixed sm:absolute left-3 right-3 sm:right-auto sm:left-0 top-[68px] sm:top-[calc(100%+10px)] sm:w-[340px] z-50 etaam-console-panel overflow-hidden shadow-etaam-lg"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-etaam-border">
        <span className="font-display font-bold text-sm text-etaam-ink">
          التنبيهات
        </span>
        {totalAlerts > 0 ? (
          <button
            type="button"
            onClick={markAllAlertsRead}
            className="text-xs font-bold text-etaam-accent-text hover:underline"
          >
            تعليم الكل كمقروء
          </button>
        ) : (
          <span className="text-[11px] font-semibold text-etaam-ink-muted">
            محدّث
          </span>
        )}
      </div>

      <div className="max-h-[340px] overflow-y-auto divide-y divide-etaam-border">
        {alertItems.length === 0 ? (
          <div className="py-10 px-4 text-center">
            <div className="h-10 w-10 rounded-xl bg-etaam-soft text-etaam-ink-muted mx-auto flex items-center justify-center mb-2.5">
              <Check className="h-5 w-5" />
            </div>
            <p className="text-sm font-bold text-etaam-ink">
              لا توجد تنبيهات جديدة
            </p>
            <p className="text-xs text-etaam-ink-muted mt-1">
              كل البلاغات والتحديثات تمت مراجعتها.
            </p>
          </div>
        ) : (
          alertItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setAlertsOpen(false)}
                className="flex items-start gap-3 px-4 py-3 hover:bg-etaam-soft transition-colors"
              >
                <div
                  className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${item.tone}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-etaam-ink truncate">
                      {item.title}
                    </p>
                    <span className="h-2 w-2 rounded-full bg-etaam-primary shrink-0" />
                  </div>
                  <p className="text-[11.5px] text-etaam-ink-muted mt-0.5 leading-snug">
                    {item.desc}
                  </p>
                  <p className="text-[10.5px] font-bold text-etaam-accent-text mt-1 tabular-nums">
                    {item.count} {item.count === 1 ? "عنصر" : "عناصر"}
                  </p>
                </div>
              </Link>
            );
          })
        )}
      </div>

      <Link
        href="/reports"
        onClick={() => setAlertsOpen(false)}
        className="block text-center text-xs font-bold text-etaam-ink-2 hover:text-etaam-ink bg-etaam-soft/60 hover:bg-etaam-soft py-2.5 border-t border-etaam-border transition-colors"
      >
        فتح مركز البلاغات والسلامة
      </Link>
    </motion.div>
  );

  // Ignara-style Profile Dropdown Menu Content
  const renderProfilePopover = () => (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.98 }}
      transition={{ duration: 0.16 }}
      className="fixed sm:absolute left-3 right-3 sm:right-auto sm:left-0 top-[68px] sm:top-[calc(100%+10px)] sm:w-[270px] z-50 etaam-console-panel overflow-hidden shadow-etaam-lg p-1.5"
    >
      <div className="px-3 py-2.5 border-b border-etaam-border mb-1">
        <p className="text-[11px] font-extrabold text-etaam-ink-muted tracking-wide uppercase truncate">
          مدير إطعام · {user?.email ?? "admin"}
        </p>
      </div>

      {/* Theme Mode Selection (Matches Ignara screenshot exactly) */}
      <div className="space-y-0.5 pb-1.5 mb-1.5 border-b border-etaam-border">
        <button
          type="button"
          onClick={() => {
            setTheme("light");
            setProfileOpen(false);
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-etaam-ink-2 hover:text-etaam-ink hover:bg-etaam-soft transition-colors"
        >
          <Sun className="h-4 w-4 text-etaam-ink-muted" />
          <span className="flex-1 text-right">نهاري (Light)</span>
          {theme === "light" ? <Check className="h-3.5 w-3.5 text-etaam-primary" /> : null}
        </button>
        <button
          type="button"
          onClick={() => {
            setTheme("dark");
            setProfileOpen(false);
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-etaam-ink-2 hover:text-etaam-ink hover:bg-etaam-soft transition-colors"
        >
          <Moon className="h-4 w-4 text-etaam-ink-muted" />
          <span className="flex-1 text-right">ليلي (Dark)</span>
          {theme === "dark" ? <Check className="h-3.5 w-3.5 text-etaam-primary" /> : null}
        </button>
        <button
          type="button"
          onClick={applySystemTheme}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-etaam-ink-2 hover:text-etaam-ink hover:bg-etaam-soft transition-colors"
        >
          <Monitor className="h-4 w-4 text-etaam-ink-muted" />
          <span className="flex-1 text-right">حسب النظام</span>
        </button>
      </div>

      {/* Navigation Actions */}
      <div className="space-y-0.5 pb-1.5 mb-1.5 border-b border-etaam-border">
        <Link
          href="/settings"
          onClick={() => setProfileOpen(false)}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-etaam-ink-2 hover:text-etaam-ink hover:bg-etaam-soft transition-colors"
        >
          <UserIcon className="h-4 w-4 text-etaam-ink-muted" />
          <span>الملف الشخصي</span>
        </Link>
        <Link
          href="/settings"
          onClick={() => setProfileOpen(false)}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-etaam-ink-2 hover:text-etaam-ink hover:bg-etaam-soft transition-colors"
        >
          <Settings className="h-4 w-4 text-etaam-ink-muted" />
          <span>إعدادات المنصة</span>
        </Link>
        <Link
          href="/support"
          onClick={() => setProfileOpen(false)}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-etaam-ink-2 hover:text-etaam-ink hover:bg-etaam-soft transition-colors"
        >
          <HelpCircle className="h-4 w-4 text-etaam-ink-muted" />
          <span>خدمة العملاء والمساعدة</span>
        </Link>
        <button
          type="button"
          onClick={() => {
            setProfileOpen(false);
            setShortcutsOpen(true);
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-etaam-ink-2 hover:text-etaam-ink hover:bg-etaam-soft transition-colors"
        >
          <Keyboard className="h-4 w-4 text-etaam-ink-muted" />
          <span className="flex-1 text-right">اختصارات لوحة المفاتيح</span>
          <kbd className="text-[10px] font-bold bg-etaam-canvas border border-etaam-border rounded-md px-1.5 py-0.5 text-etaam-ink-muted">
            ?
          </kbd>
        </button>
      </div>

      {/* Sign out */}
      {user ? (
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-etaam-danger hover:bg-etaam-danger-light transition-colors"
        >
          <LogOut className="h-4 w-4" />
          <span>تسجيل الخروج</span>
        </button>
      ) : (
        <Link
          href="/login"
          onClick={() => setProfileOpen(false)}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-etaam-primary hover:bg-etaam-light transition-colors"
        >
          <LogIn className="h-4 w-4" />
          <span>تسجيل الدخول</span>
        </Link>
      )}
    </motion.div>
  );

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

      {/* Navigation Sections (Exact Ignara Airy Layout — zero clutter) */}
      <nav className={`flex-1 ${collapsed ? "px-2.5" : "px-3.5"} space-y-5 overflow-y-auto pb-3`}>
        {renderNavGroup(OPERATIONS_NAV, collapsed, "العمليات")}

        <div className="border-t border-etaam-border pt-4 space-y-1">
          {renderNavGroup(GOVERNANCE_NAV, collapsed, "المتابعة والإدارة")}

          {/* Collapsible "أدوات إضافية" for secondary pages */}
          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            title={collapsed ? "أدوات إضافية" : undefined}
            className={`w-full flex items-center ${
              collapsed ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2"
            } rounded-xl text-[13px] font-semibold text-etaam-ink-muted hover:bg-etaam-soft hover:text-etaam-ink transition-colors`}
          >
            <MoreHorizontal className="h-[18px] w-[18px] shrink-0" />
            {!collapsed ? (
              <>
                <span className="flex-1 text-right">أدوات إضافية</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    moreOpen ? "rotate-180" : ""
                  }`}
                />
              </>
            ) : null}
          </button>

          <AnimatePresence initial={false}>
            {moreOpen ? (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18 }}
                className="overflow-hidden pt-0.5"
              >
                {renderNavGroup(MORE_TOOLS_NAV, collapsed)}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </nav>

      {/* Bottom Footer matching Ignara 1:1 (Settings / Support / Status Ring) */}
      <div className={`${collapsed ? "px-2.5 py-3" : "px-3.5 py-3.5"} border-t border-etaam-border space-y-1`}>
        <Link
          href="/settings"
          title="الإعدادات"
          onClick={() => setMobileOpen(false)}
          className={`relative flex items-center ${
            collapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"
          } rounded-xl text-[13px] font-semibold transition-colors ${
            pathname === "/settings"
              ? "text-white etaam-nav-active"
              : "text-etaam-ink-muted hover:text-etaam-ink hover:bg-etaam-soft"
          }`}
        >
          <Settings className="h-[18px] w-[18px] shrink-0" />
          {!collapsed ? <span>الإعدادات</span> : null}
        </Link>

        <Link
          href="/support"
          title="خدمة العملاء"
          onClick={() => setMobileOpen(false)}
          className={`relative flex items-center ${
            collapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"
          } rounded-xl text-[13px] font-semibold transition-colors ${
            pathname === "/support"
              ? "text-white etaam-nav-active"
              : "text-etaam-ink-muted hover:text-etaam-ink hover:bg-etaam-soft"
          }`}
        >
          <Headphones className="h-[18px] w-[18px] shrink-0" />
          {!collapsed ? (
            <>
              <span className="flex-1">خدمة العملاء</span>
              {(badgeCountByHref["/support"] ?? 0) > 0 ? (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-extrabold flex items-center justify-center bg-etaam-soft text-etaam-ink-2 border border-etaam-border tabular-nums">
                  {badgeCountByHref["/support"]}
                </span>
              ) : null}
            </>
          ) : null}
        </Link>

        <Link
          href="/"
          title="عرض الموقع التعريفي"
          onClick={() => setMobileOpen(false)}
          className={`flex items-center ${
            collapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"
          } rounded-xl text-[13px] font-semibold text-etaam-ink-muted hover:text-etaam-ink hover:bg-etaam-soft transition-colors`}
        >
          <Globe className="h-[18px] w-[18px] shrink-0" />
          {!collapsed ? <span>الموقع التعريفي</span> : null}
        </Link>

        {!collapsed ? (
          <Link
            href="/reports"
            onClick={() => setMobileOpen(false)}
            className="mt-2.5 flex items-center gap-3 rounded-2xl bg-etaam-surface border border-etaam-border p-3 hover:border-etaam-border-2 transition-colors"
          >
            <div className="relative h-10 w-10 rounded-full border-[3px] border-etaam-card-3 flex items-center justify-center shrink-0">
              <span
                className="absolute inset-[-3px] rounded-full border-[3px] border-etaam-primary"
                style={{
                  clipPath: totalAlerts > 0 ? "inset(0 0 0 25%)" : "inset(0 0 0 0)",
                }}
              />
              <span className="text-[10.5px] font-extrabold text-etaam-ink tabular-nums">
                {totalAlerts}
              </span>
            </div>
            <div className="min-w-0 leading-tight">
              <p className="text-[11px] font-semibold text-etaam-ink-muted">
                تنبيهات اليوم
              </p>
              <p className="text-xs font-bold text-etaam-ink truncate mt-0.5">
                {totalAlerts > 0 ? `${totalAlerts} تحديث نشط` : "النظام مستقر"}
              </p>
            </div>
          </Link>
        ) : null}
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

      {/* Keyboard Shortcuts Modal (?) */}
      {shortcutsOpen ? (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="etaam-console-panel w-full max-w-sm p-5 shadow-etaam-lg space-y-3"
          >
            <div className="flex items-center justify-between pb-2 border-b border-etaam-border">
              <h3 className="font-display font-bold text-sm text-etaam-ink">
                اختصارات لوحة المفاتيح
              </h3>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="p-1 rounded-lg text-etaam-ink-muted hover:bg-etaam-soft"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {[
              { key: "⌘K / Ctrl+K", desc: "فتح البحث والتنقل السريع" },
              { key: "N", desc: "إضافة حاوية جديدة" },
              { key: "?", desc: "عرض هذه الاختصارات" },
              { key: "ESC", desc: "إغلاق أي نافذة أو قائمة" },
            ].map((s) => (
              <div
                key={s.key}
                className="flex items-center justify-between text-xs py-1"
              >
                <span className="text-etaam-ink-2 font-medium">{s.desc}</span>
                <kbd className="font-bold text-[11px] bg-etaam-soft border border-etaam-border rounded-lg px-2 py-0.5 text-etaam-ink tabular-nums">
                  {s.key}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* Mobile Topbar — Exact Ignara Layout with Official Etaam Logo & Popovers */}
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

            {/* Mobile Bell Alerts Popover */}
            <div ref={mobileAlertsRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setAlertsOpen((prev) => !prev);
                }}
                aria-label="التنبيهات"
                className="relative h-9 w-9 shrink-0 rounded-xl bg-etaam-surface border border-etaam-border text-etaam-ink-2 hover:text-etaam-ink flex items-center justify-center active:scale-95 transition-all"
              >
                <Bell className="h-[17px] w-[17px]" />
                {totalAlerts > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-etaam-primary text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-etaam-canvas tabular-nums">
                    {totalAlerts > 99 ? "99+" : totalAlerts}
                  </span>
                ) : null}
              </button>
              <AnimatePresence>{alertsOpen ? renderAlertsPopover() : null}</AnimatePresence>
            </div>

            {/* Mobile Profile Menu Popover */}
            <div ref={mobileProfileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setAlertsOpen(false);
                  setProfileOpen((prev) => !prev);
                }}
                aria-label="حساب المدير"
                className="relative h-9 w-9 shrink-0 rounded-full bg-[#e8b8a2] text-[#1d1e21] flex items-center justify-center text-xs font-extrabold active:scale-95 transition-all"
              >
                {initials}
                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-etaam-good ring-2 ring-etaam-canvas" />
              </button>
              <AnimatePresence>{profileOpen ? renderProfilePopover() : null}</AnimatePresence>
            </div>
          </div>
        </header>

        {/* Desktop Top Header Bar with Working Alerts & Profile Popovers */}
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

            {/* Desktop Bell Alerts Popover */}
            <div ref={alertsRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setAlertsOpen((prev) => !prev);
                }}
                aria-label="التنبيهات"
                aria-expanded={alertsOpen}
                className={`relative h-9 w-9 rounded-xl border flex items-center justify-center transition-colors ${
                  alertsOpen
                    ? "bg-etaam-soft border-etaam-border-2 text-etaam-ink"
                    : "bg-etaam-surface border-etaam-border hover:bg-etaam-soft text-etaam-ink-2"
                }`}
              >
                <Bell className="h-4 w-4" />
                {totalAlerts > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-etaam-primary text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-etaam-canvas tabular-nums">
                    {totalAlerts > 99 ? "99+" : totalAlerts}
                  </span>
                ) : null}
              </button>
              <AnimatePresence>{alertsOpen ? renderAlertsPopover() : null}</AnimatePresence>
            </div>

            {/* Desktop Profile Menu Popover */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setAlertsOpen(false);
                  setProfileOpen((prev) => !prev);
                }}
                aria-expanded={profileOpen}
                className={`flex items-center gap-2.5 pl-2.5 pr-1.5 py-1 rounded-full border transition-colors ${
                  profileOpen
                    ? "bg-etaam-soft border-etaam-border-2"
                    : "bg-etaam-surface border-etaam-border hover:bg-etaam-soft"
                }`}
              >
                <div className="relative h-7 w-7 rounded-full bg-[#e8b8a2] text-[#1d1e21] flex items-center justify-center text-xs font-extrabold shrink-0">
                  {initials}
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-etaam-good ring-2 ring-etaam-surface" />
                </div>
                <div className="leading-tight min-w-0 max-w-[140px] text-right">
                  <p className="text-xs font-bold text-etaam-ink truncate">
                    مدير إطعام
                  </p>
                  <p className="text-[10px] text-etaam-ink-muted truncate">
                    {user?.email ?? "admin"}
                  </p>
                </div>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-etaam-ink-muted transition-transform ${
                    profileOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              <AnimatePresence>{profileOpen ? renderProfilePopover() : null}</AnimatePresence>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 pt-2 pb-28 sm:px-7 lg:px-9 lg:py-6 lg:pb-12">
          <div className="max-w-[1440px] mx-auto">{children}</div>
        </main>

        {/* Mobile Bottom Floating Pill Bar — Exact Ignara Layout */}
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
