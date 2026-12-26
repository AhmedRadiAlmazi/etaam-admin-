import { unstable_cache } from "next/cache";
import { getAdminFirestore } from "@/lib/firebase/admin";

export interface PublicImpactStats {
  binsCount: number;
  coolingBinsCount: number;
  claimedMealsCount: number;
  availableMealsCount: number;
  partnersCount: number;
  hasLiveStats: boolean;
}

const EMPTY_STATS: PublicImpactStats = {
  binsCount: 0,
  coolingBinsCount: 0,
  claimedMealsCount: 0,
  availableMealsCount: 0,
  partnersCount: 0,
  hasLiveStats: false,
};

async function fetchPublicImpactStatsUncached(): Promise<PublicImpactStats> {
  const db = getAdminFirestore();
  if (!db) return EMPTY_STATS;

  try {
    const [binsSnap, coolingSnap, claimedSnap, availableSnap, partnersSnap] =
      await Promise.all([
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
      ]);

    return {
      binsCount: binsSnap.data().count,
      coolingBinsCount: coolingSnap.data().count,
      claimedMealsCount: claimedSnap.data().count,
      availableMealsCount: availableSnap.data().count,
      partnersCount: partnersSnap.data().count,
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
