import { ImageResponse } from "next/og";

export const runtime = "edge";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";
export const alt = "Et'aam — Smart Food Sharing Platform";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background:
            "linear-gradient(135deg, #26282C 0%, #1F2124 55%, #312520 100%)",
          color: "#F3F1ED",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        {/* Subtle ember glow */}
        <div
          style={{
            position: "absolute",
            top: "-120px",
            right: "-120px",
            width: "520px",
            height: "520px",
            borderRadius: "999px",
            background:
              "radial-gradient(circle, rgba(238,82,48,0.34) 0%, rgba(238,82,48,0) 70%)",
          }}
        />

        {/* Header Brand Row */}
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "18px",
              background: "linear-gradient(140deg, #FF7B3A 0%, #EE5230 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "34px",
              fontWeight: 800,
              color: "#FFFFFF",
              boxShadow: "0 16px 36px -10px rgba(238,82,48,0.55)",
            }}
          >
            E
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                fontSize: "30px",
                fontWeight: 800,
                letterSpacing: "-0.02em",
                color: "#F3F1ED",
              }}
            >
              Et&apos;aam
            </span>
            <span style={{ fontSize: "18px", color: "#A4A4A9" }}>
              Community Food Sharing Platform
            </span>
          </div>
        </div>

        {/* Center Message */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
            maxWidth: "880px",
          }}
        >
          <div
            style={{
              fontSize: "62px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#FFFFFF",
            }}
          >
            Share surplus food with{" "}
            <span style={{ color: "#FF7B3A" }}>dignity</span> &amp; safety.
          </div>
          <div style={{ fontSize: "26px", color: "#C8C6C2", lineHeight: 1.4 }}>
            Smart refrigerated &amp; dry neighborhood bins. Free, no account
            required, and updated live.
          </div>
        </div>

        {/* Bottom Action Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              padding: "16px 28px",
              borderRadius: "18px",
              background: "#EE5230",
              color: "#FFFFFF",
              fontSize: "22px",
              fontWeight: 700,
            }}
          >
            Download Latest Android APK
          </div>
          <div
            style={{
              fontSize: "20px",
              color: "#A4A4A9",
              letterSpacing: "0.01em",
            }}
          >
            etaam-admin.vercel.app/download
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
