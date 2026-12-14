import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  getAdminFirestore,
  verifyAdminSessionCookie,
} from "@/lib/firebase/admin";
import { checkRateLimit } from "@/lib/services/rate-limit.service";

const USER_AGENT = "EtaamAdminDashboard/1.0 (+https://etaam.org)";

interface GeocodeItem {
  displayName: string;
  shortName: string;
  latitude: number;
  longitude: number;
}

async function searchWithPhoton(query: string): Promise<GeocodeItem[]> {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "6");
  url.searchParams.set("lat", "15.3694");
  url.searchParams.set("lon", "44.1910");

  const res = await fetch(url.toString(), {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];

  const data = (await res.json()) as {
    features?: Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: {
        name?: string;
        city?: string;
        state?: string;
        country?: string;
        district?: string;
      };
    }>;
  };

  return (data.features || [])
    .map((f) => {
      const coords = f.geometry?.coordinates;
      const p = f.properties || {};
      const lng = Number(coords?.[0] ?? 0);
      const lat = Number(coords?.[1] ?? 0);
      const shortName = p.name || p.district || p.city || query;
      const parts = [p.name, p.district, p.city, p.state, p.country].filter(
        Boolean
      );
      const displayName = parts.length > 0 ? parts.join("، ") : shortName;
      return { displayName, shortName, latitude: lat, longitude: lng };
    })
    .filter((item) => Number.isFinite(item.latitude) && item.latitude !== 0);
}

async function searchWithNominatim(query: string): Promise<GeocodeItem[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "6");
  url.searchParams.set("accept-language", "ar");
  url.searchParams.set("countrycodes", "ye");
  url.searchParams.set("addressdetails", "1");

  const res = await fetch(url.toString(), {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];

  const data = (await res.json()) as Array<{
    display_name?: string;
    name?: string;
    lat?: string;
    lon?: string;
  }>;

  return data.map((item) => {
    const displayName = item.display_name || query;
    const shortName =
      item.name?.trim() || displayName.split(",")[0]?.trim() || query;
    return {
      displayName,
      shortName,
      latitude: Number(item.lat),
      longitude: Number(item.lon),
    };
  });
}

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const admin = await verifyAdminSessionCookie(sessionCookie);
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بهذه العملية" }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (db) {
    const rate = await checkRateLimit(db, {
      operation: "search_requests",
      subjectId: admin.uid,
      isAnonymous: false,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "تم تجاوز الحد المسموح لطلبات البحث الجغرافي." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() || "";

  if (query.length < 2) {
    return NextResponse.json({ results: [] });
  }

  // Try Photon first (fast, no strict rate limits), then Nominatim fallback
  try {
    const photonResults = await searchWithPhoton(query);
    if (photonResults.length > 0) {
      return NextResponse.json({ results: photonResults });
    }
  } catch {
    // Fallback to Nominatim
  }

  try {
    const nominatimResults = await searchWithNominatim(query);
    return NextResponse.json({ results: nominatimResults });
  } catch {
    return NextResponse.json(
      { error: "تعذر الاتصال بخدمة البحث الجغرافي حالياً، حاول مرة أخرى." },
      { status: 504 }
    );
  }
}
