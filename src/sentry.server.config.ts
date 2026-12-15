import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn:
    process.env.NEXT_PUBLIC_SENTRY_DSN ||
    "https://3edb89658d6349396458ee49da37d8a6@o4512594244927488.ingest.us.sentry.io/4512605392076800",
  environment: process.env.VERCEL_ENV || process.env.NODE_ENV,

  // Capture 100% of traces in development, 10% in production
  tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,
});
