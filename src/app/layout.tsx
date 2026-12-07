import type { Metadata } from "next";
import { Cairo, IBM_Plex_Sans_Arabic } from "next/font/google";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AdminFeedbackProvider } from "@/components/AdminFeedbackProvider";
import "./globals.css";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["600", "700", "800", "900"],
  variable: "--font-display",
  display: "swap",
});

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
  display: "swap",
});

export const metadata: Metadata = {
  title: "إطعام (Et'aam) — منصة حفظ النعمة والتكافل المجتمعي الذكي",
  description:
    "منصة إطعام المجتمعية للحد من هدر الطعام عبر شبكة حاويات ذكية ومبردة في الأحياء السكنية — مجاناً، بكرامة، وبلا شروط.",
};

const themeInitScript = `
(function(){
  try {
    var s = localStorage.getItem('etaam-theme-mode');
    if (s === 'dark' || (!s && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${ibmPlexArabic.variable} ${cairo.variable} scroll-smooth`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans antialiased bg-etaam-canvas text-etaam-ink selection:bg-etaam-primary/20 selection:text-etaam-primary overflow-x-hidden">
        <ThemeProvider>
          <AdminFeedbackProvider>{children}</AdminFeedbackProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
