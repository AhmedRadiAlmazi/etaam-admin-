import { unstable_cache } from "next/cache";
import { getAdminFirestore } from "../firebase/admin";

export const ADMIN_CACHE_TAGS = {
  bins: "admin-bins",
  categories: "admin-categories",
  settings: "admin-settings",
} as const;
import {
  DEFAULT_FEATURE_ACCESS,
  DEFAULT_HEARTFELT_MESSAGES,
  DEFAULT_SUPPORT_SETTINGS,
  type AdminUserRecord,
  type AppSettingsRecord,
  type AuditAction,
  type AuditLogRecord,
  type AuditResource,
  type BackgroundJobRecord,
  type BackgroundJobStatus,
  type BackgroundJobType,
  type BannerRecord,
  type BinRecord,
  type DeviceRecord,
  type DonorSummaryRecord,
  type ExpiryPolicySource,
  type FeatureAccessMap,
  type FeatureKey,
  type FoodCategoryRecord,
  type FoodItemRecord,
  type FoodRatingRecord,
  type HeartfeltMessageKey,
  type HeartfeltMessagesMap,
  type NotificationRecord,
  type PartnerRecord,
  type PartnerType,
  type ReportRecord,
  type SupportChatRecord,
  type SupportChatStatus,
  type SupportMessageRecord,
  type SupportSettings,
} from "@/types";

export interface DashboardStats {
  totalBins: number;
  cooledBins: number;
  availableFood: number;
  pendingDepositFood: number;
  claimedFood: number;
  openReports: number;
  activeCategories: number;
  totalUsers: number;
  installedDevices: number;
  devicesWithAccount: number;
  devicesWithoutAccount: number;
  activeDevicesLast7Days: number;
  totalRatings: number;
  isLiveFirebase: boolean;
}

/**
 * 100% Live Cloud Firestore reads via Firebase Admin SDK.
 * ZERO hardcoded sample bins, categories, food items, or stats.
 */
export interface MealActivityPoint {
  key: string;
  label: string;
  fullLabel: string;
  total: number;
  claimed: number;
}

export interface MealActivitySeries {
  d14: MealActivityPoint[];
  d30: MealActivityPoint[];
  w13: MealActivityPoint[];
  targets: {
    d14: number;
    d30: number;
    w13: number;
  };
}

function toUtcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatArabicShortDay(date: Date): string {
  return new Intl.DateTimeFormat("ar-YE", {
    day: "numeric",
    month: "short",
  }).format(date);
}

function computeTarget(points: MealActivityPoint[], minTarget: number): number {
  const sum = points.reduce((acc, p) => acc + p.total, 0);
  if (sum === 0) return minTarget;
  const avg = sum / points.length;
  return Math.max(minTarget, Math.ceil(avg * 1.15));
}

export async function getMealActivitySeries(): Promise<MealActivitySeries> {
  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const startUtc = new Date(todayUtc.getTime() - 90 * 24 * 60 * 60 * 1000);

  const dayTotals = new Map<string, { total: number; claimed: number }>();
  const db = getAdminFirestore();

  if (db) {
    try {
      const snap = await db
        .collection("food_items")
        .where("createdAt", ">=", startUtc)
        .select("createdAt", "status")
        .get();

      for (const doc of snap.docs) {
        const d = doc.data();
        const created: Date | undefined = d.createdAt?.toDate?.();
        if (!created) continue;
        const key = toUtcDayKey(created);
        const bucket = dayTotals.get(key) ?? { total: 0, claimed: 0 };
        bucket.total += 1;
        if (d.status === "claimed") bucket.claimed += 1;
        dayTotals.set(key, bucket);
      }
    } catch {
      // Fallback to empty buckets if index or field is unavailable
    }
  }

  const buildDays = (count: number): MealActivityPoint[] => {
    const out: MealActivityPoint[] = [];
    for (let i = count - 1; i >= 0; i--) {
      const date = new Date(todayUtc.getTime() - i * 24 * 60 * 60 * 1000);
      const key = toUtcDayKey(date);
      const vals = dayTotals.get(key) ?? { total: 0, claimed: 0 };
      out.push({
        key,
        label: i === 0 ? "اليوم" : `${date.getUTCDate()}`,
        fullLabel: formatArabicShortDay(date),
        total: vals.total,
        claimed: vals.claimed,
      });
    }
    return out;
  };

  const d14 = buildDays(14);
  const d30 = buildDays(30);

  const w13: MealActivityPoint[] = [];
  for (let w = 12; w >= 0; w--) {
    const weekEnd = new Date(todayUtc.getTime() - w * 7 * 24 * 60 * 60 * 1000);
    const weekStart = new Date(weekEnd.getTime() - 6 * 24 * 60 * 60 * 1000);
    let total = 0;
    let claimed = 0;
    for (let d = 0; d < 7; d++) {
      const cursor = new Date(weekStart.getTime() + d * 24 * 60 * 60 * 1000);
      const vals = dayTotals.get(toUtcDayKey(cursor));
      if (vals) {
        total += vals.total;
        claimed += vals.claimed;
      }
    }
    w13.push({
      key: `w-${w}`,
      label: w === 0 ? "الحالي" : `أ-${w}`,
      fullLabel: `${formatArabicShortDay(weekStart)} — ${formatArabicShortDay(weekEnd)}`,
      total,
      claimed,
    });
  }

  return {
    d14,
    d30,
    w13,
    targets: {
      d14: computeTarget(d14, 3),
      d30: computeTarget(d30, 3),
      w13: computeTarget(w13, 10),
    },
  };
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const db = getAdminFirestore();
  if (!db) {
    return {
      totalBins: 0,
      cooledBins: 0,
      availableFood: 0,
      pendingDepositFood: 0,
      claimedFood: 0,
      openReports: 0,
      activeCategories: 0,
      totalUsers: 0,
      installedDevices: 0,
      devicesWithAccount: 0,
      devicesWithoutAccount: 0,
      activeDevicesLast7Days: 0,
      totalRatings: 0,
      isLiveFirebase: false,
    };
  }

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    totalBinsAgg,
    cooledBinsAgg,
    availableFoodAgg,
    pendingDepositFoodAgg,
    claimedFoodAgg,
    openReportsAgg,
    activeCategoriesAgg,
    totalUsersAgg,
    installedDevicesAgg,
    devicesWithAccountAgg,
    activeDevicesAgg,
    totalRatingsAgg,
  ] = await Promise.all([
    db.collection("bins").count().get(),
    db.collection("bins").where("hasCooling", "==", true).count().get(),
    db.collection("food_items").where("status", "==", "available").count().get(),
    db.collection("food_items").where("status", "==", "pending_deposit").count().get(),
    db.collection("food_items").where("status", "==", "claimed").count().get(),
    db.collection("reports").where("status", "==", "open").count().get(),
    db.collection("food_categories").where("isActive", "==", true).count().get(),
    db.collection("users").count().get(),
    db.collection("devices").count().get(),
    db.collection("devices").where("hasAccount", "==", true).count().get(),
    db.collection("devices").where("lastActiveAt", ">=", sevenDaysAgo).count().get(),
    db.collection("food_ratings").count().get(),
  ]);

  const installedDevices = installedDevicesAgg.data().count;
  const devicesWithAccount = devicesWithAccountAgg.data().count;
  const devicesWithoutAccount = Math.max(0, installedDevices - devicesWithAccount);

  return {
    totalBins: totalBinsAgg.data().count,
    cooledBins: cooledBinsAgg.data().count,
    availableFood: availableFoodAgg.data().count,
    pendingDepositFood: pendingDepositFoodAgg.data().count,
    claimedFood: claimedFoodAgg.data().count,
    openReports: openReportsAgg.data().count,
    activeCategories: activeCategoriesAgg.data().count,
    totalUsers: totalUsersAgg.data().count,
    installedDevices,
    devicesWithAccount,
    devicesWithoutAccount,
    activeDevicesLast7Days: activeDevicesAgg.data().count,
    totalRatings: totalRatingsAgg.data().count,
    isLiveFirebase: true,
  };
}

async function fetchBinsUncached(): Promise<BinRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db.collection("bins").orderBy("createdAt", "desc").get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      name: String(d.name ?? ""),
      description: String(d.description ?? ""),
      address: String(d.address ?? ""),
      neighborhood: String(d.neighborhood ?? ""),
      city: String(d.city ?? ""),
      latitude: Number(d.location?.latitude ?? 0),
      longitude: Number(d.location?.longitude ?? 0),
      geohash: String(d.geohash ?? ""),
      hasCooling: Boolean(d.hasCooling),
      status: d.status ?? "active",
      availableFoodCount: Number(d.availableFoodCount ?? 0),
    };
  });
}

const getCachedBins = unstable_cache(fetchBinsUncached, ["admin-bins-list"], {
  revalidate: 60,
  tags: [ADMIN_CACHE_TAGS.bins],
});

export async function listBins(max?: number): Promise<BinRecord[]> {
  const bins = await getCachedBins();
  return typeof max === "number" && max > 0 ? bins.slice(0, max) : bins;
}

async function fetchCategoriesUncached(): Promise<FoodCategoryRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("food_categories")
    .orderBy("sortOrder", "asc")
    .get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      nameAr: String(d.nameAr ?? ""),
      nameEn: String(d.nameEn ?? ""),
      icon: String(d.icon ?? "restaurant"),
      requiresCooling: Boolean(d.requiresCooling),
      defaultExpiryMinutes: Number(d.defaultExpiryMinutes ?? 240),
      expiryPolicyEnabled: d.expiryPolicyEnabled !== false,
      safetyGuidelinesAr: String(d.safetyGuidelinesAr ?? ""),
      sortOrder: Number(d.sortOrder ?? 99),
      isActive: Boolean(d.isActive),
    };
  });
}

const getCachedCategories = unstable_cache(
  fetchCategoriesUncached,
  ["admin-categories-list"],
  {
    revalidate: 300,
    tags: [ADMIN_CACHE_TAGS.categories],
  }
);

export async function listCategories(): Promise<FoodCategoryRecord[]> {
  return getCachedCategories();
}

export async function listRecentFoodItems(
  max = 200
): Promise<FoodItemRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("food_items")
    .orderBy("createdAt", "desc")
    .limit(max)
    .get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      title: String(d.title ?? ""),
      description: String(d.description ?? ""),
      imageUrl: String(d.imageUrl || d.thumbnailUrl || ""),
      categoryId: String(d.categoryId ?? ""),
      categoryNameAr: String(d.categoryNameAr ?? ""),
      requiresCooling: Boolean(d.requiresCooling),
      binId: String(d.binId ?? ""),
      binName: String(d.binName ?? ""),
      status: d.status ?? "pending_deposit",
      preparedAt: d.preparedAt?.toDate?.()?.toISOString() ?? "",
      publishedAt: d.publishedAt?.toDate?.()?.toISOString() ?? "",
      depositedAt: d.depositedAt?.toDate?.()?.toISOString() ?? "",
      expiresAt: d.expiresAt?.toDate?.()?.toISOString() ?? "",
      expiredAt: d.expiredAt?.toDate?.()?.toISOString() ?? "",
      customExpiryMinutes:
        typeof d.customExpiryMinutes === "number" && Number.isFinite(d.customExpiryMinutes)
          ? d.customExpiryMinutes
          : null,
      appliedExpiryMinutes:
        typeof d.appliedExpiryMinutes === "number" && Number.isFinite(d.appliedExpiryMinutes)
          ? d.appliedExpiryMinutes
          : null,
      expiryPolicySource:
        d.expiryPolicySource === "custom" ||
        d.expiryPolicySource === "category" ||
        d.expiryPolicySource === "system_default"
          ? (d.expiryPolicySource as ExpiryPolicySource)
          : undefined,
      reportCount: Number(d.reportCount ?? 0),
      donorUid: String(d.donorUid ?? ""),
      donorDeviceId: String(d.donorDeviceId ?? ""),
      donorDisplayName: String(d.donorDisplayName ?? ""),
      donorHasAccount: Boolean(d.donorHasAccount),
      ratingCount: Number(d.ratingCount ?? 0),
      averageRating: Number(d.averageRating ?? 0),
    };
  });
}

export async function listDevices(options?: {
  includeFoodStats?: boolean;
}): Promise<DeviceRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const includeFoodStats = options?.includeFoodStats ?? true;

  const [snap, foodSnap] = await Promise.all([
    db.collection("devices").orderBy("lastActiveAt", "desc").limit(300).get(),
    includeFoodStats
      ? db
        .collection("food_items")
        .select("status", "donorUid", "donorDeviceId")
        .limit(500)
        .get()
      : Promise.resolve(null),
  ]);

  const countByKey = new Map<string, { published: number; claimed: number }>();
  const bump = (key: string, claimed: boolean) => {
    if (!key) return;
    const prev = countByKey.get(key) ?? { published: 0, claimed: 0 };
    prev.published += 1;
    if (claimed) prev.claimed += 1;
    countByKey.set(key, prev);
  };

  if (foodSnap) {
    for (const doc of foodSnap.docs) {
      const f = doc.data();
      const isClaimed = f.status === "claimed";
      const fUid = String(f.donorUid ?? "");
      const fDev = String(f.donorDeviceId ?? "");
      if (fUid) bump(`u:${fUid}`, isClaimed);
      if (fDev) bump(`d:${fDev}`, isClaimed);
    }
  }

  const rawRecords: DeviceRecord[] = snap.docs.map((doc) => {
    const d = doc.data();
    const uid = String(d.uid ?? "");
    const email = String(d.email ?? "").trim();
    const byUid = uid ? countByKey.get(`u:${uid}`) : undefined;
    const byDev = countByKey.get(`d:${doc.id}`);
    const publishedCount = Math.max(
      byUid?.published ?? 0,
      byDev?.published ?? 0,
      Number(d.publishedCount ?? 0)
    );
    const claimedCount = Math.max(byUid?.claimed ?? 0, byDev?.claimed ?? 0);

    return {
      deviceId: doc.id,
      uid,
      email,
      deviceModel: String(d.deviceModel ?? ""),
      hasAccount: Boolean(d.hasAccount) || email.length > 0,
      platform: String(d.platform ?? "other"),
      notificationsEnabled: Boolean(d.notificationsEnabled),
      donorDisplayName: String(d.donorDisplayName ?? "").trim(),
      lastKnownGeohash5: d.lastKnownGeohash5
        ? String(d.lastKnownGeohash5)
        : null,
      firstInstalledAt: d.firstInstalledAt?.toDate?.()?.toISOString() ?? "",
      lastActiveAt: d.lastActiveAt?.toDate?.()?.toISOString() ?? "",
      publishedCount,
      claimedCount,
      isBanned: Boolean(d.isBanned),
      bannedUntil: d.bannedUntil?.toDate?.()?.toISOString() ?? null,
      banReason: String(d.banReason ?? ""),
    };
  });

  // Deduplicate rows by account email or verified UID so the same user
  // appears ONCE in the Users table, with all their devices/sessions inside linkedDevices.
  const grouped = new Map<string, DeviceRecord>();
  const nowMs = Date.now();

  const isBannedRecord = (r: DeviceRecord): boolean => {
    if (r.isBanned) return true;
    if (r.bannedUntil) {
      const ts = new Date(r.bannedUntil).getTime();
      if (!Number.isNaN(ts) && ts > nowMs) return true;
    }
    return false;
  };

  for (const rec of rawRecords) {
    const groupKey = rec.email
      ? `email:${rec.email.toLowerCase()}`
      : rec.hasAccount && rec.uid
        ? `uid:${rec.uid}`
        : `dev:${rec.deviceId}`;

    const sessionEntry = {
      deviceId: rec.deviceId,
      uid: rec.uid,
      deviceModel: rec.deviceModel,
      platform: rec.platform,
      hasAccount: rec.hasAccount,
      firstInstalledAt: rec.firstInstalledAt,
      lastActiveAt: rec.lastActiveAt,
    };

    const existing = grouped.get(groupKey);
    if (!existing) {
      grouped.set(groupKey, {
        ...rec,
        linkedDevices: [sessionEntry],
      });
      continue;
    }

    existing.linkedDevices = [...(existing.linkedDevices ?? []), sessionEntry];

    // Prefer hardware-bound device ID (hw_...) as primary if available
    if (
      !existing.deviceId.startsWith("hw_") &&
      rec.deviceId.startsWith("hw_")
    ) {
      existing.deviceId = rec.deviceId;
      if (rec.deviceModel) existing.deviceModel = rec.deviceModel;
    }

    if (!existing.donorDisplayName && rec.donorDisplayName) {
      existing.donorDisplayName = rec.donorDisplayName;
    }
    if (!existing.email && rec.email) {
      existing.email = rec.email;
    }
    if (!existing.deviceModel && rec.deviceModel) {
      existing.deviceModel = rec.deviceModel;
    }
    if (!existing.uid && rec.uid) {
      existing.uid = rec.uid;
    }
    existing.hasAccount = existing.hasAccount || rec.hasAccount;
    existing.publishedCount = Math.max(
      existing.publishedCount,
      rec.publishedCount
    );
    existing.claimedCount = Math.max(existing.claimedCount, rec.claimedCount);

    if (
      rec.lastActiveAt &&
      (!existing.lastActiveAt || rec.lastActiveAt > existing.lastActiveAt)
    ) {
      existing.lastActiveAt = rec.lastActiveAt;
    }
    if (
      rec.firstInstalledAt &&
      (!existing.firstInstalledAt ||
        rec.firstInstalledAt < existing.firstInstalledAt)
    ) {
      existing.firstInstalledAt = rec.firstInstalledAt;
    }

    if (isBannedRecord(rec) && !isBannedRecord(existing)) {
      existing.isBanned = rec.isBanned;
      existing.bannedUntil = rec.bannedUntil;
      existing.banReason = rec.banReason;
    }
  }

  return Array.from(grouped.values()).sort((a, b) =>
    (b.lastActiveAt || "").localeCompare(a.lastActiveAt || "")
  );
}

export async function listFoodRatings(): Promise<FoodRatingRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("food_ratings")
    .orderBy("createdAt", "desc")
    .limit(300)
    .get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      foodItemId: String(d.foodItemId ?? ""),
      binId: String(d.binId ?? ""),
      categoryId: String(d.categoryId ?? ""),
      categoryNameAr: String(d.categoryNameAr ?? ""),
      donorUid: String(d.donorUid ?? ""),
      raterUid: String(d.raterUid ?? ""),
      deviceId: String(d.deviceId ?? ""),
      rating: Number(d.rating ?? 0),
      tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
      comment: String(d.comment ?? ""),
      createdAt: d.createdAt?.toDate?.()?.toISOString() ?? "",
    };
  });
}

export function buildDonorSummaries(
  items: FoodItemRecord[],
  devices: DeviceRecord[]
): DonorSummaryRecord[] {
  const deviceByUid = new Map<string, DeviceRecord>();
  for (const dev of devices) {
    if (dev.uid) deviceByUid.set(dev.uid, dev);
  }

  const map = new Map<
    string,
    {
      donorUid: string;
      donorDeviceId: string;
      displayName: string;
      hasAccount: boolean;
      totalPublished: number;
      totalClaimed: number;
      ratingSum: number;
      ratingCount: number;
    }
  >();

  for (const item of items) {
    const key = item.donorUid || item.donorDeviceId || "unknown";
    const dev = item.donorUid ? deviceByUid.get(item.donorUid) : undefined;
    const existing = map.get(key) ?? {
      donorUid: item.donorUid,
      donorDeviceId: item.donorDeviceId || dev?.deviceId || "",
      displayName:
        item.donorDisplayName || dev?.donorDisplayName || "",
      hasAccount: item.donorHasAccount || Boolean(dev?.hasAccount),
      totalPublished: 0,
      totalClaimed: 0,
      ratingSum: 0,
      ratingCount: 0,
    };

    existing.totalPublished += 1;
    if (item.status === "claimed") existing.totalClaimed += 1;
    if (item.ratingCount > 0) {
      existing.ratingCount += item.ratingCount;
      existing.ratingSum += item.averageRating * item.ratingCount;
    }
    if (!existing.displayName && item.donorDisplayName) {
      existing.displayName = item.donorDisplayName;
    }

    map.set(key, existing);
  }

  return Array.from(map.entries())
    .map(([donorKey, entry]) => ({
      donorKey,
      donorUid: entry.donorUid,
      donorDeviceId: entry.donorDeviceId,
      displayName: entry.displayName,
      hasAccount: entry.hasAccount,
      totalPublished: entry.totalPublished,
      totalClaimed: entry.totalClaimed,
      ratingCount: entry.ratingCount,
      averageRating:
        entry.ratingCount > 0
          ? Number((entry.ratingSum / entry.ratingCount).toFixed(2))
          : 0,
    }))
    .sort((a, b) => {
      if (b.averageRating !== a.averageRating) {
        return b.averageRating - a.averageRating;
      }
      return b.totalPublished - a.totalPublished;
    });
}

export async function listDonorSummaries(
  prefetchedItems?: FoodItemRecord[]
): Promise<DonorSummaryRecord[]> {
  const [items, devices] = await Promise.all([
    prefetchedItems ? Promise.resolve(prefetchedItems) : listRecentFoodItems(),
    listDevices({ includeFoodStats: false }),
  ]);
  return buildDonorSummaries(items, devices);
}

export async function listBanners(): Promise<BannerRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("app_banners")
    .orderBy("sortOrder", "asc")
    .get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    const theme =
      d.colorTheme === "cyan" || d.colorTheme === "amber"
        ? d.colorTheme
        : "emerald";
    const lat =
      typeof d.latitude === "number" && Number.isFinite(d.latitude)
        ? d.latitude
        : null;
    const lng =
      typeof d.longitude === "number" && Number.isFinite(d.longitude)
        ? d.longitude
        : null;
    return {
      id: doc.id,
      title: String(d.title ?? ""),
      body: String(d.body ?? ""),
      badge: String(d.badge ?? ""),
      colorTheme: theme,
      imageUrl: String(d.imageUrl || d.thumbnailUrl || ""),
      imageFit:
        d.imageFit === "indigo" || d.imageFit === "cover"
          ? d.imageFit
          : "blur",
      isActive: Boolean(d.isActive),
      sortOrder: Number(d.sortOrder ?? 1),
      isAd: Boolean(d.isAd),
      advertiserName: String(d.advertiserName ?? ""),
      details: String(d.details ?? ""),
      locationText: String(d.locationText ?? ""),
      latitude: lat,
      longitude: lng,
      whatsapp: String(d.whatsapp ?? ""),
      phone: String(d.phone ?? ""),
      actionUrl: String(d.actionUrl ?? ""),
      actionLabel: String(d.actionLabel ?? ""),
      startAt: typeof d.startAt === "string" && d.startAt.trim() ? d.startAt.trim() : null,
      endAt: typeof d.endAt === "string" && d.endAt.trim() ? d.endAt.trim() : null,
      impressionsCount: Number.isFinite(Number(d.impressionsCount)) ? Number(d.impressionsCount) : 0,
      clicksCount: Number.isFinite(Number(d.clicksCount)) ? Number(d.clicksCount) : 0,
      whatsappClicks: Number.isFinite(Number(d.whatsappClicks)) ? Number(d.whatsappClicks) : 0,
      phoneClicks: Number.isFinite(Number(d.phoneClicks)) ? Number(d.phoneClicks) : 0,
      mapClicks: Number.isFinite(Number(d.mapClicks)) ? Number(d.mapClicks) : 0,
      linkClicks: Number.isFinite(Number(d.linkClicks)) ? Number(d.linkClicks) : 0,
      postContractImpressions: Number.isFinite(Number(d.postContractImpressions))
        ? Number(d.postContractImpressions)
        : 0,
      postContractClicks: Number.isFinite(Number(d.postContractClicks))
        ? Number(d.postContractClicks)
        : 0,
    };
  });
}

export async function listNotifications(): Promise<NotificationRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("notifications")
    .orderBy("createdAt", "desc")
    .limit(150)
    .get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      type: d.type ?? "system",
      title: String(d.title ?? ""),
      body: String(d.body ?? ""),
      binId: d.binId ? String(d.binId) : null,
      foodItemId: d.foodItemId ? String(d.foodItemId) : null,
      recipientUid: d.recipientUid ? String(d.recipientUid) : null,
      targetGeohashPrefix: d.targetGeohashPrefix
        ? String(d.targetGeohashPrefix)
        : null,
      radiusKm: Number(d.radiusKm ?? 5),
      isActive: d.isActive !== false,
      createdAt: d.createdAt?.toDate?.()?.toISOString() ?? "",
    };
  });
}

export async function listReports(): Promise<ReportRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("reports")
    .orderBy("createdAt", "desc")
    .limit(100)
    .get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      foodItemId: String(d.foodItemId ?? ""),
      binId: String(d.binId ?? ""),
      reason: d.reason ?? "other",
      notes: String(d.notes ?? ""),
      status: d.status ?? "open",
      createdAt: d.createdAt?.toDate?.()?.toISOString() ?? "",
    };
  });
}

export async function listAdminUsers(): Promise<AdminUserRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db.collection("admin_users").get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      uid: doc.id,
      email: String(d.email ?? ""),
      displayName: String(d.displayName ?? ""),
      role: d.role === "super_admin" ? "super_admin" : "moderator",
      isActive: Boolean(d.isActive),
    };
  });
}

async function fetchAppSettingsUncached(): Promise<AppSettingsRecord | null> {
  const db = getAdminFirestore();
  if (!db) return null;

  const snap = await db.collection("app_settings").doc("global").get();
  if (!snap.exists) return null;
  const d = snap.data() ?? {};
  const rawAccess = (d.featureAccess as Record<string, unknown> | undefined) ?? {};
  const featureAccess: FeatureAccessMap = { ...DEFAULT_FEATURE_ACCESS };
  (Object.keys(DEFAULT_FEATURE_ACCESS) as FeatureKey[]).forEach((key) => {
    if (typeof rawAccess[key] === "boolean") {
      featureAccess[key] = rawAccess[key] as boolean;
    }
  });

  const rawHeartfelt =
    (d.heartfeltMessages as Record<string, unknown> | undefined) ?? {};
  const heartfeltMessages: HeartfeltMessagesMap = {
    ...DEFAULT_HEARTFELT_MESSAGES,
  };
  (Object.keys(DEFAULT_HEARTFELT_MESSAGES) as HeartfeltMessageKey[]).forEach(
    (key) => {
      const entry = rawHeartfelt[key] as Record<string, unknown> | undefined;
      if (entry && typeof entry === "object") {
        heartfeltMessages[key] = {
          enabled:
            typeof entry.enabled === "boolean"
              ? entry.enabled
              : DEFAULT_HEARTFELT_MESSAGES[key].enabled,
          title:
            typeof entry.title === "string" && entry.title.trim()
              ? entry.title.trim()
              : DEFAULT_HEARTFELT_MESSAGES[key].title,
          body:
            typeof entry.body === "string" && entry.body.trim()
              ? entry.body.trim()
              : DEFAULT_HEARTFELT_MESSAGES[key].body,
        };
      }
    }
  );

  const rawSupport =
    (d.supportSettings as Record<string, unknown> | undefined) ?? {};
  const rawGuestLimit = Number(rawSupport.guestMessageLimit);
  const supportSettings: SupportSettings = {
    enabled:
      typeof rawSupport.enabled === "boolean"
        ? rawSupport.enabled
        : DEFAULT_SUPPORT_SETTINGS.enabled,
    disabledMessageAr:
      typeof rawSupport.disabledMessageAr === "string" &&
        rawSupport.disabledMessageAr.trim()
        ? rawSupport.disabledMessageAr.trim()
        : DEFAULT_SUPPORT_SETTINGS.disabledMessageAr,
    allowGuestMessages:
      typeof rawSupport.allowGuestMessages === "boolean"
        ? rawSupport.allowGuestMessages
        : DEFAULT_SUPPORT_SETTINGS.allowGuestMessages,
    guestMessageLimit:
      Number.isFinite(rawGuestLimit) && rawGuestLimit >= 0
        ? Math.round(rawGuestLimit)
        : DEFAULT_SUPPORT_SETTINGS.guestMessageLimit,
    welcomeMessageAr:
      typeof rawSupport.welcomeMessageAr === "string" &&
        rawSupport.welcomeMessageAr.trim()
        ? rawSupport.welcomeMessageAr.trim()
        : DEFAULT_SUPPORT_SETTINGS.welcomeMessageAr,
  };

  return {
    searchRadiusKm: Number(d.searchRadiusKm ?? 5),
    maxPendingDepositMinutes: Number(d.maxPendingDepositMinutes ?? 60),
    defaultFoodExpiryMinutes:
      typeof d.defaultFoodExpiryMinutes === "number" &&
      Number.isFinite(d.defaultFoodExpiryMinutes) &&
      d.defaultFoodExpiryMinutes >= 15
        ? Math.round(d.defaultFoodExpiryMinutes)
        : 240,
    postClaimReportWindowMinutes:
      typeof d.postClaimReportWindowMinutes === "number" &&
      Number.isFinite(d.postClaimReportWindowMinutes) &&
      d.postClaimReportWindowMinutes >= 1 &&
      d.postClaimReportWindowMinutes <= 10080
        ? Math.round(d.postClaimReportWindowMinutes)
        : 4320,
    autoReportThreshold: Number(d.autoReportThreshold ?? 2),
    enableUserAccounts: Boolean(d.enableUserAccounts),
    maintenanceMode: Boolean(d.maintenanceMode),
    safetyNoticeAr: String(d.safetyNoticeAr ?? ""),
    featureAccess,
    heartfeltMessages,
    supportSettings,
  };
}

const getCachedAppSettings = unstable_cache(
  fetchAppSettingsUncached,
  ["admin-app-settings"],
  {
    revalidate: 300,
    tags: [ADMIN_CACHE_TAGS.settings],
  }
);

export async function getAppSettings(): Promise<AppSettingsRecord | null> {
  return getCachedAppSettings();
}

export async function listPartners(): Promise<PartnerRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("partners")
    .orderBy("createdAt", "desc")
    .limit(200)
    .get();

  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      name: String(d.name ?? ""),
      type: (d.type as PartnerType) || "restaurant",
      city: String(d.city ?? ""),
      neighborhood: String(d.neighborhood ?? ""),
      binId: d.binId ? String(d.binId) : null,
      binName: String(d.binName ?? ""),
      dailyScheduleAr: String(d.dailyScheduleAr ?? ""),
      phone: String(d.phone ?? ""),
      notes: String(d.notes ?? ""),
      isVerified: Boolean(d.isVerified),
      isActive: d.isActive !== false,
      createdAt: d.createdAt?.toDate?.()?.toISOString() ?? "",
    };
  });
}

export async function listAuditLogs(max = 150): Promise<AuditLogRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("audit_logs")
    .orderBy("createdAt", "desc")
    .limit(max)
    .get();

  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      actorUid: String(d.actorUid ?? ""),
      actorEmail: String(d.actorEmail ?? ""),
      actorName: String(d.actorName ?? ""),
      actorRole: String(d.actorRole ?? "moderator"),
      action: (d.action as AuditAction) || "update",
      resource: (d.resource as AuditResource) || "bin",
      resourceId: String(d.resourceId ?? ""),
      summary: String(d.summary ?? ""),
      previousValue:
        d.previousValue && typeof d.previousValue === "object"
          ? (d.previousValue as Record<string, unknown>)
          : null,
      newValue:
        d.newValue && typeof d.newValue === "object"
          ? (d.newValue as Record<string, unknown>)
          : null,
      createdAt: d.createdAt?.toDate?.()?.toISOString() ?? "",
    };
  });
}

export async function listBackgroundJobs(max = 100): Promise<BackgroundJobRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("background_jobs")
    .orderBy("updatedAt", "desc")
    .limit(max)
    .get();

  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      type: d.type === "expiration" ? ("expiration" as BackgroundJobType) : ("notification" as BackgroundJobType),
      dedupeKey: String(d.dedupeKey ?? doc.id),
      status:
        d.status === "succeeded" || d.status === "failed"
          ? (d.status as BackgroundJobStatus)
          : "pending",
      attempts: Number(d.attempts ?? 0),
      maxAttempts: Number(d.maxAttempts ?? 5),
      lastError: String(d.lastError ?? ""),
      foodItemId: typeof d.foodItemId === "string" ? d.foodItemId : null,
      binId: typeof d.binId === "string" ? d.binId : null,
      summary: String(d.summary ?? ""),
      nextRetryAt: d.nextRetryAt?.toDate?.()?.toISOString() ?? null,
      createdAt: d.createdAt?.toDate?.()?.toISOString() ?? "",
      updatedAt: d.updatedAt?.toDate?.()?.toISOString() ?? "",
    };
  });
}

export interface SecurityEventRecord {
  id: string;
  eventType: string;
  severity: "low" | "medium" | "high" | "critical";
  uid: string | null;
  isAnonymous: boolean;
  operation: string;
  reason: string;
  metadata: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export async function listSecurityEvents(max = 100): Promise<SecurityEventRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("security_events")
    .orderBy("createdAt", "desc")
    .limit(max)
    .get();

  return snap.docs.map((doc) => {
    const d = doc.data();
    const sev =
      d.severity === "low" ||
      d.severity === "high" ||
      d.severity === "critical"
        ? d.severity
        : "medium";
    return {
      id: doc.id,
      eventType: String(d.eventType ?? "suspicious_activity"),
      severity: sev,
      uid: typeof d.uid === "string" ? d.uid : null,
      isAnonymous: Boolean(d.isAnonymous),
      operation: String(d.operation ?? ""),
      reason: String(d.reason ?? ""),
      metadata:
        d.metadata && typeof d.metadata === "object"
          ? (d.metadata as Record<string, string | number | boolean | null>)
          : {},
      createdAt: d.createdAt?.toDate?.()?.toISOString() ?? "",
    };
  });
}

export async function listExpirationAuditLogs(max = 100): Promise<AuditLogRecord[]> {
  const all = await listAuditLogs(Math.max(max * 2, 200));
  return all
    .filter(
      (log) =>
        log.resource === "expiration" ||
        (log.resource === "category" && log.previousValue !== null)
    )
    .slice(0, max);
}

export async function listSupportChats(max = 200): Promise<SupportChatRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("support_chats")
    .orderBy("lastMessageAt", "desc")
    .limit(max)
    .get();

  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      deviceId: String(d.deviceId ?? doc.id),
      userUid: String(d.userUid ?? ""),
      userDisplayName: String(d.userDisplayName ?? ""),
      userEmail: String(d.userEmail ?? ""),
      hasAccount: Boolean(d.hasAccount),
      platform: String(d.platform ?? "android"),
      deviceModel: String(d.deviceModel ?? ""),
      status: (d.status as SupportChatStatus) === "resolved" ? "resolved" : "open",
      guestMessageCount: Number(d.guestMessageCount ?? 0),
      lastMessageText: String(d.lastMessageText ?? ""),
      lastMessageAt:
        d.lastMessageAt?.toDate?.()?.toISOString() ??
        d.updatedAt?.toDate?.()?.toISOString() ??
        "",
      lastMessageSender:
        d.lastMessageSender === "admin" || d.lastMessageSender === "system"
          ? d.lastMessageSender
          : "user",
      unreadByAdmin: Number(d.unreadByAdmin ?? 0),
      unreadByUser: Number(d.unreadByUser ?? 0),
      createdAt: d.createdAt?.toDate?.()?.toISOString() ?? "",
      updatedAt: d.updatedAt?.toDate?.()?.toISOString() ?? "",
    };
  });
}

export async function listSupportMessages(
  chatId: string,
  max = 200
): Promise<SupportMessageRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("support_chats")
    .doc(chatId)
    .collection("messages")
    .orderBy("createdAt", "asc")
    .limitToLast(max)
    .get();

  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      chatId,
      senderRole:
        d.senderRole === "admin" || d.senderRole === "system"
          ? d.senderRole
          : "user",
      senderUid: String(d.senderUid ?? ""),
      senderName: String(d.senderName ?? ""),
      text: String(d.text ?? ""),
      imageUrl: String(d.imageUrl ?? ""),
      createdAt: d.createdAt?.toDate?.()?.toISOString() ?? "",
    };
  });
}
