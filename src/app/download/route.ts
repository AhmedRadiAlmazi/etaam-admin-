import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore } from "@/lib/firebase/admin";
import { getLatestMobileRelease } from "@/lib/services/mobile-release.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const release = await getLatestMobileRelease();

  if (release.available && release.apkUrl) {
    try {
      const db = getAdminFirestore();
      if (db) {
        await db
          .collection("app_settings")
          .doc("mobile_release")
          .set(
            {
              downloadCount: FieldValue.increment(1),
              lastDownloadAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
      }
    } catch (err) {
      console.error("[download] Failed to increment downloadCount:", err);
    }

    return NextResponse.redirect(release.apkUrl, {
      status: 302,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  }

  const fallbackUrl = new URL("/#download", request.url);
  return NextResponse.redirect(fallbackUrl, { status: 302 });
}
