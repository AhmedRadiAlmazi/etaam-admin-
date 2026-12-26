import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AdminFeedbackProvider } from "@/components/AdminFeedbackProvider";
import "./globals.css";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-arabic",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://etaam-admin.vercel.app"),
  title: "إطعام (Et'aam) — منصة حفظ النعمة والتكافل المجتمعي الذكي",
  description:
    "منصة إطعام المجتمعية للحد من هدر الطعام عبر شبكة حاويات ذكية ومبردة في الأحياء السكنية — مجاناً، بكرامة، وبلا شروط. حمّل تطبيق الأندرويد مباشرة الآن.",
  openGraph: {
    type: "website",
    locale: "ar_YE",
    url: "https://etaam-admin.vercel.app",
    siteName: "إطعام — Et'aam",
    title: "إطعام | نشارك الفائض ونصنع الأثر بكرامة",
    description:
      "حمّل أحدث نسخة APK من تطبيق إطعام مجاناً، وتعرّف على أقرب حاوية مبردة أو عادية في حيّك بدون تسجيل دخول.",
  },
  twitter: {
    card: "summary_large_image",
    title: "إطعام | منصة حفظ النعمة الذكية",
    description:
      "شبكة حاويات ذكية ومبردة لمشاركة فائض الطعام بكرامة وأمان — حمّل تطبيق الأندرويد مباشرة.",
  },
};

const themeInitScript = `
(function(){
  try {
    var s = localStorage.getItem('etaam-theme-mode');
    if (s === 'dark' || (!s && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      document.documentElement.classList.add('dark');
    }
    if (localStorage.getItem('etaam-sidebar-rail') === '1') {
      document.documentElement.classList.add('is-rail');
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
      className={`${cairo.variable} scroll-smooth`}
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
