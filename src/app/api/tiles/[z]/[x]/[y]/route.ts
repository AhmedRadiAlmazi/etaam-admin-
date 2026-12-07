import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  verifyAdminSessionCookie,
} from "@/lib/firebase/admin";

const USER_AGENT = "EtaamAdminDashboard/1.0 (+https://etaam.org)";

export async function GET(
  request: Request,
  context: { params: Promise<{ z: string; x: string; y: string }> }
) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const admin = await verifyAdminSessionCookie(sessionCookie);
  if (!admin) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { z, x, y } = await context.params;
  const zi = Number(z);
  const xi = Number(x);
  const yi = Number(y);
  const maxTile = 2 ** zi;

  if (
    !Number.isInteger(zi) ||
    !Number.isInteger(xi) ||
    !Number.isInteger(yi) ||
    zi < 0 ||
    zi > 20 ||
    xi < 0 ||
    yi < 0 ||
    xi >= maxTile ||
    yi >= maxTile
  ) {
    return new NextResponse("Invalid tile coordinates", { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const layer = searchParams.get("layer") || "osm";

  const upstreams =
    layer === "hot"
      ? [
          `https://a.tile.openstreetmap.fr/hot/${zi}/${xi}/${yi}.png`,
          `https://b.tile.openstreetmap.fr/hot/${zi}/${xi}/${yi}.png`,
          `https://tile.openstreetmap.org/${zi}/${xi}/${yi}.png`,
        ]
      : [
          `https://tile.openstreetmap.org/${zi}/${xi}/${yi}.png`,
          `https://tile.openstreetmap.de/${zi}/${xi}/${yi}.png`,
        ];

  for (const url of upstreams) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "image/avif,image/webp,image/png,image/jpeg,*/*",
        },
        signal: AbortSignal.timeout(8000),
      });

      if (res.ok) {
        const buffer = await res.arrayBuffer();
        const contentType = res.headers.get("content-type") || "image/png";
        return new NextResponse(buffer, {
          status: 200,
          headers: {
            "Content-Type": contentType,
            "Cache-Control": "private, max-age=86400",
          },
        });
      }
    } catch {
      // Try next fallback upstream
    }
  }

  return new NextResponse("Tile unavailable", { status: 502 });
}
