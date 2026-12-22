import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-arabic)", "Segoe UI", "Tahoma", "sans-serif"],
        display: ["var(--font-arabic)", "Segoe UI", "Tahoma", "sans-serif"],
      },
      colors: {
        etaam: {
          primary: "var(--etaam-primary)",
          glow: "var(--etaam-glow)",
          "accent-text": "var(--etaam-accent-text)",
          indigo: "var(--etaam-indigo)",
          "indigo-light": "var(--etaam-indigo-light)",
          dark: "var(--etaam-dark)",
          light: "var(--etaam-light)",
          amber: "var(--etaam-amber)",
          "amber-glow": "var(--etaam-amber-glow)",
          "amber-light": "var(--etaam-amber-light)",
          warm: "var(--etaam-amber)",
          cooling: "var(--etaam-cooling)",
          "cooling-light": "var(--etaam-cooling-light)",
          good: "var(--etaam-good)",
          "good-light": "var(--etaam-good-light)",
          danger: "var(--etaam-danger)",
          "danger-light": "var(--etaam-danger-light)",
          canvas: "var(--etaam-canvas)",
          side: "var(--etaam-side)",
          surface: "var(--etaam-surface)",
          soft: "var(--etaam-soft)",
          "card-3": "var(--etaam-card-3)",
          panel: "var(--etaam-panel)",
          border: "var(--etaam-border)",
          "border-2": "var(--etaam-border-2)",
          ink: "var(--etaam-ink)",
          "ink-2": "var(--etaam-ink-2)",
          "ink-muted": "var(--etaam-ink-muted)",
          thumb: "var(--etaam-thumb)",
          "on-thumb": "var(--etaam-on-thumb)",
        },
      },
      boxShadow: {
        etaam: "var(--etaam-shadow)",
        "etaam-lg": "var(--etaam-shadow-lg)",
        "etaam-glow": "0 1px 0 rgba(255, 255, 255, 0.18) inset, 0 16px 36px -12px var(--etaam-accent-glow)",
      },
    },
  },
  plugins: [],
};

export default config;
