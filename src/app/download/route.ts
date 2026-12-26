import { NextResponse } from "next/server";
import { getLatestMobileRelease } from "@/lib/services/mobile-release.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const release = await getLatestMobileRelease();

  if (release.available && release.apkUrl) {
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
