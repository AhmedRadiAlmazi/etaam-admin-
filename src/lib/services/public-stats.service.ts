import { unstable_cache } from "next/cache";
import { getAdminFirestore } from "@/lib/firebase/admin";

export interface PublicImpactStats {
  binsCount: number;
  coolingBinsCount: number;
  claimedMealsCount: number;
  availableMealsCount: number;
  partnersCount: number;
  neighborhoods: string[];
  hasLiveStats: boolean;
}

const EMPTY_STATS: PublicImpactStats = {
  binsCount: 0,
  coolingBinsCount: 0,
  claimedMealsCount: 0,
  availableMealsCount: 0,
  partnersCount: 0,
  neighborhoods: [],
  hasLiveStats: false,
};

async function fetchPublicImpactStatsUncached(): Promise<PublicImpactStats> {
  const db = getAdminFirestore();
  if (!db) return EMPTY_STATS;

  try {
    const [
      binsSnap,
      coolingSnap,
      claimedSnap,
      availableSnap,
      partnersSnap,
      neighborhoodsSnap,
    ] = await Promise.all([
      db.collection("bins").count().get(),
      db.collection("bins").where("hasCooling", "==", true).count().get(),
      db
        .collection("food_items")
        .where("status", "==", "claimed")
        .count()
        .get(),
      db
        .collection("food_items")
        .where("status", "==", "available")
        .count()
        .get(),
      db.collection("partners").count().get(),
      db.collection("bins").select("neighborhood").limit(120).get(),
    ]);

    const seen = new Set<string>();
    const neighborhoods: string[] = [];
    for (const doc of neighborhoodsSnap.docs) {
      const raw = doc.get("neighborhood");
      if (typeof raw !== "string") continue;
      const clean = raw.trim();
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      neighborhoods.push(clean);
      if (neighborhoods.length >= 12) break;
    }

    return {
      binsCount: binsSnap.data().count,
      coolingBinsCount: coolingSnap.data().count,
      claimedMealsCount: claimedSnap.data().count,
      availableMealsCount: availableSnap.data().count,
      partnersCount: partnersSnap.data().count,
      neighborhoods,
      hasLiveStats: true,
    };
  } catch (err) {
    console.error("[public-stats] Failed to load live impact stats:", err);
    return EMPTY_STATS;
  }
}

export const getPublicImpactStats = unstable_cache(
  fetchPublicImpactStatsUncached,
  ["etaam-public-impact-stats"],
  {
    revalidate: 300,
    tags: ["public-impact-stats"],
  }
);
