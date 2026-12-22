"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";

type ThemeMode = "light" | "dark";

interface ThemeContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  toggleTheme: () => {},
  setTheme: () => {},
});

const STORAGE_KEY = "etaam-theme-mode";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("light");

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY) as ThemeMode | null;
    const initial: ThemeMode =
      stored === "dark" || stored === "light"
        ? stored
        : window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
    setThemeState(initial);
    document.documentElement.classList.toggle("dark", initial === "dark");
  }, []);

  function setTheme(mode: ThemeMode) {
    setThemeState(mode);
    window.localStorage.setItem(STORAGE_KEY, mode);
    document.documentElement.classList.toggle("dark", mode === "dark");
  }

  function toggleTheme() {
    setTheme(theme === "dark" ? "light" : "dark");
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useEtaamTheme() {
  return useContext(ThemeContext);
}

/**
 * Animated Light / Dark Mode Switch matching the approved concept mockup.
 */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme } = useEtaamTheme();
  const isDark = theme === "dark";

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? "التبديل إلى الوضع النهاري" : "التبديل إلى الوضع الليلي"}
        className="relative h-9 w-9 shrink-0 rounded-xl border border-etaam-border bg-etaam-surface text-etaam-ink-2 hover:text-etaam-ink hover:border-etaam-border-2 hover:bg-etaam-soft flex items-center justify-center transition-all active:scale-95"
      >
        <motion.div
          key={theme}
          initial={{ rotate: -40, scale: 0.7, opacity: 0 }}
          animate={{ rotate: 0, scale: 1, opacity: 1 }}
          transition={{ duration: 0.22 }}
        >
          {isDark ? (
            <Sun className="h-[18px] w-[18px]" />
          ) : (
            <Moon className="h-[18px] w-[18px]" />
          )}
        </motion.div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="w-full flex items-center justify-between gap-2 rounded-2xl border border-etaam-border bg-etaam-canvas/80 px-3 py-2 text-xs font-bold text-etaam-ink transition-all hover:border-etaam-primary/35"
    >
      <span
        className={`inline-flex items-center gap-1.5 transition-opacity ${
          !isDark ? "text-etaam-primary opacity-100" : "text-etaam-ink-muted opacity-65"
        }`}
      >
        <Sun className="h-3.5 w-3.5" />
        <span>نهاري</span>
      </span>

      <div
        className={`relative h-6 w-12 rounded-full p-0.5 transition-colors duration-300 ${
          isDark ? "bg-indigo-600" : "bg-orange-400"
        }`}
      >
        <motion.div
          layout
          transition={{ type: "spring", stiffness: 500, damping: 32 }}
          className={`h-5 w-5 rounded-full bg-white shadow-sm flex items-center justify-center ${
            isDark ? "mr-auto" : "ml-auto"
          }`}
        >
          {isDark ? (
            <Moon className="h-3 w-3 text-indigo-700" />
          ) : (
            <Sun className="h-3 w-3 text-orange-500" />
          )}
        </motion.div>
      </div>

      <span
        className={`inline-flex items-center gap-1.5 transition-opacity ${
          isDark ? "text-indigo-400 opacity-100" : "text-etaam-ink-muted opacity-65"
        }`}
      >
        <Moon className="h-3.5 w-3.5" />
        <span>ليلي</span>
      </span>
    </button>
  );
}
