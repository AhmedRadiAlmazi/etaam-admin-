import { NextResponse } from "next/server";
import { getLatestMobileRelease } from "@/lib/services/mobile-release.service";

export const revalidate = 300;

export async function GET() {
  const release = await getLatestMobileRelease();

  return NextResponse.json(release, {
    status: release.available ? 200 : 404,
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
