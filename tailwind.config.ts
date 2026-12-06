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
        display: ["var(--font-display)", "var(--font-arabic)", "sans-serif"],
      },
      colors: {
        etaam: {
          primary: "var(--etaam-primary)",
          glow: "var(--etaam-glow)",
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
          danger: "var(--etaam-danger)",
          "danger-light": "var(--etaam-danger-light)",
          canvas: "var(--etaam-canvas)",
          surface: "var(--etaam-surface)",
          soft: "var(--etaam-soft)",
          border: "var(--etaam-border)",
          ink: "var(--etaam-ink)",
          "ink-muted": "var(--etaam-ink-muted)",
        },
      },
      boxShadow: {
        etaam: "var(--etaam-shadow)",
        "etaam-lg": "var(--etaam-shadow-lg)",
        "etaam-glow": "0 0 0 1px rgba(249, 115, 22, 0.25), 0 16px 38px -12px rgba(249, 115, 22, 0.42)",
      },
    },
  },
  plugins: [],
};

export default config;
