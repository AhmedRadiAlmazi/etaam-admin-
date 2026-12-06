import { getAdminFirestore } from "../firebase/admin";
import {
  DEFAULT_FEATURE_ACCESS,
  type AdminUserRecord,
  type AppSettingsRecord,
  type BannerRecord,
  type BinRecord,
  type DeviceRecord,
  type DonorSummaryRecord,
  type FeatureAccessMap,
  type FeatureKey,
  type FoodCategoryRecord,
  type FoodItemRecord,
  type FoodRatingRecord,
  type NotificationRecord,
  type ReportRecord,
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

  const [
    binsSnap,
    foodSnap,
    reportsSnap,
    categoriesSnap,
    usersSnap,
    devicesSnap,
    ratingsSnap,
  ] = await Promise.all([
    db.collection("bins").get(),
    db.collection("food_items").get(),
    db.collection("reports").where("status", "==", "open").get(),
    db.collection("food_categories").where("isActive", "==", true).get(),
    db.collection("users").get(),
    db.collection("devices").get(),
    db.collection("food_ratings").get(),
  ]);

  let cooledBins = 0;
  binsSnap.forEach((doc) => {
    if (doc.data().hasCooling === true) cooledBins++;
  });

  let availableFood = 0;
  let pendingDepositFood = 0;
  let claimedFood = 0;
  foodSnap.forEach((doc) => {
    const status = doc.data().status;
    if (status === "available") availableFood++;
    if (status === "pending_deposit") pendingDepositFood++;
    if (status === "claimed") claimedFood++;
  });

  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  let devicesWithAccount = 0;
  let devicesWithoutAccount = 0;
  let activeDevicesLast7Days = 0;

  devicesSnap.forEach((doc) => {
    const d = doc.data();
    if (d.hasAccount === true) {
      devicesWithAccount++;
    } else {
      devicesWithoutAccount++;
    }
    const lastActiveMs = d.lastActiveAt?.toDate?.()?.getTime?.() ?? 0;
    if (lastActiveMs >= sevenDaysAgoMs) {
      activeDevicesLast7Days++;
    }
  });

  return {
    totalBins: binsSnap.size,
    cooledBins,
    availableFood,
    pendingDepositFood,
    claimedFood,
    openReports: reportsSnap.size,
    activeCategories: categoriesSnap.size,
    totalUsers: usersSnap.size,
    installedDevices: devicesSnap.size,
    devicesWithAccount,
    devicesWithoutAccount,
    activeDevicesLast7Days,
    totalRatings: ratingsSnap.size,
    isLiveFirebase: true,
  };
}

export async function listBins(): Promise<BinRecord[]> {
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

export async function listCategories(): Promise<FoodCategoryRecord[]> {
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
      safetyGuidelinesAr: String(d.safetyGuidelinesAr ?? ""),
      sortOrder: Number(d.sortOrder ?? 99),
      isActive: Boolean(d.isActive),
    };
  });
}

export async function listRecentFoodItems(): Promise<FoodItemRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("food_items")
    .orderBy("createdAt", "desc")
    .limit(200)
    .get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      title: String(d.title ?? ""),
      description: String(d.description ?? ""),
      imageUrl: String(d.imageUrl ?? ""),
      categoryId: String(d.categoryId ?? ""),
      categoryNameAr: String(d.categoryNameAr ?? ""),
      requiresCooling: Boolean(d.requiresCooling),
      binId: String(d.binId ?? ""),
      binName: String(d.binName ?? ""),
      status: d.status ?? "pending_deposit",
      preparedAt: d.preparedAt?.toDate?.()?.toISOString() ?? "",
      publishedAt: d.publishedAt?.toDate?.()?.toISOString() ?? "",
      expiresAt: d.expiresAt?.toDate?.()?.toISOString() ?? "",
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

export async function listDevices(): Promise<DeviceRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("devices")
    .orderBy("lastActiveAt", "desc")
    .limit(300)
    .get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      deviceId: doc.id,
      uid: String(d.uid ?? ""),
      hasAccount: Boolean(d.hasAccount),
      platform: String(d.platform ?? "other"),
      notificationsEnabled: Boolean(d.notificationsEnabled),
      donorDisplayName: String(d.donorDisplayName ?? ""),
      lastKnownGeohash5: d.lastKnownGeohash5
        ? String(d.lastKnownGeohash5)
        : null,
      firstInstalledAt: d.firstInstalledAt?.toDate?.()?.toISOString() ?? "",
      lastActiveAt: d.lastActiveAt?.toDate?.()?.toISOString() ?? "",
    };
  });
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

export async function listDonorSummaries(): Promise<DonorSummaryRecord[]> {
  const [items, devices] = await Promise.all([
    listRecentFoodItems(),
    listDevices(),
  ]);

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
    return {
      id: doc.id,
      title: String(d.title ?? ""),
      body: String(d.body ?? ""),
      badge: String(d.badge ?? ""),
      colorTheme: theme,
      imageUrl: String(d.imageUrl ?? ""),
      isActive: Boolean(d.isActive),
      sortOrder: Number(d.sortOrder ?? 1),
    };
  });
}

export async function listNotifications(): Promise<NotificationRecord[]> {
  const db = getAdminFirestore();
  if (!db) return [];

  const snap = await db
    .collection("notifications")
    .orderBy("createdAt", "desc")
    .limit(60)
    .get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      type: d.type ?? "system",
      title: String(d.title ?? ""),
      body: String(d.body ?? ""),
      targetGeohashPrefix: d.targetGeohashPrefix
        ? String(d.targetGeohashPrefix)
        : null,
      radiusKm: Number(d.radiusKm ?? 5),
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

export async function getAppSettings(): Promise<AppSettingsRecord | null> {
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

  return {
    searchRadiusKm: Number(d.searchRadiusKm ?? 5),
    maxPendingDepositMinutes: Number(d.maxPendingDepositMinutes ?? 60),
    autoReportThreshold: Number(d.autoReportThreshold ?? 2),
    enableUserAccounts: Boolean(d.enableUserAccounts),
    maintenanceMode: Boolean(d.maintenanceMode),
    safetyNoticeAr: String(d.safetyNoticeAr ?? ""),
    featureAccess,
  };
}
