export type BinStatus = "active" | "maintenance" | "inactive";

export type FoodItemStatus =
  | "pending_deposit"
  | "available"
  | "claimed"
  | "expired"
  | "reported"
  | "deleted";

export type ReportReason = "not_found" | "spoiled" | "unsafe" | "other";
export type ReportStatus = "open" | "reviewed" | "resolved" | "dismissed";

export interface BinRecord {
  id: string;
  name: string;
  description: string;
  address: string;
  neighborhood: string;
  city: string;
  latitude: number;
  longitude: number;
  geohash: string;
  hasCooling: boolean;
  status: BinStatus;
  availableFoodCount: number;
}

export interface FoodCategoryRecord {
  id: string;
  nameAr: string;
  nameEn: string;
  icon: string;
  requiresCooling: boolean;
  defaultExpiryMinutes: number;
  safetyGuidelinesAr: string;
  sortOrder: number;
  isActive: boolean;
}

export interface FoodItemRecord {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  categoryId: string;
  categoryNameAr: string;
  requiresCooling: boolean;
  binId: string;
  binName: string;
  status: FoodItemStatus;
  preparedAt: string;
  publishedAt: string;
  expiresAt: string;
  reportCount: number;
  donorUid: string;
  donorDeviceId: string;
  donorDisplayName: string;
  donorHasAccount: boolean;
  ratingCount: number;
  averageRating: number;
}

export interface DeviceRecord {
  deviceId: string;
  uid: string;
  hasAccount: boolean;
  platform: string;
  notificationsEnabled: boolean;
  donorDisplayName: string;
  lastKnownGeohash5: string | null;
  firstInstalledAt: string;
  lastActiveAt: string;
}

export interface FoodRatingRecord {
  id: string;
  foodItemId: string;
  binId: string;
  categoryId: string;
  categoryNameAr: string;
  donorUid: string;
  raterUid: string;
  deviceId: string;
  rating: number;
  tags: string[];
  comment: string;
  createdAt: string;
}

export interface DonorSummaryRecord {
  donorKey: string;
  donorUid: string;
  donorDeviceId: string;
  displayName: string;
  hasAccount: boolean;
  totalPublished: number;
  totalClaimed: number;
  ratingCount: number;
  averageRating: number;
}

export interface BannerRecord {
  id: string;
  title: string;
  body: string;
  badge: string;
  colorTheme: "emerald" | "cyan" | "amber";
  imageUrl: string;
  isActive: boolean;
  sortOrder: number;
}

export interface NotificationRecord {
  id: string;
  type: "new_food_nearby" | "food_expiring" | "system" | "violation_warning";
  title: string;
  body: string;
  targetGeohashPrefix: string | null;
  radiusKm: number;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  foodItemId: string;
  binId: string;
  reason: ReportReason;
  notes: string;
  status: ReportStatus;
  createdAt: string;
}

export type FeatureKey =
  | "publishFood"
  | "confirmDeposit"
  | "claimFood"
  | "rateFood"
  | "reportFood"
  | "viewMapAndBins"
  | "routeNavigation"
  | "notifications";

export type FeatureAccessMap = Record<FeatureKey, boolean>;

export const DEFAULT_FEATURE_ACCESS: FeatureAccessMap = {
  publishFood: false,
  confirmDeposit: false,
  claimFood: false,
  rateFood: false,
  reportFood: false,
  viewMapAndBins: false,
  routeNavigation: false,
  notifications: false,
};

export const FEATURE_LABELS_AR: Record<
  FeatureKey,
  { title: string; description: string }
> = {
  publishFood: {
    title: "نشر طعام فائض",
    description: "تصوير الطعام ونشره في التطبيق",
  },
  confirmDeposit: {
    title: "تأكيد وضع الطعام في الحاوية",
    description: "تحويل الإعلان من بانتظار الإيداع إلى متاح",
  },
  claimFood: {
    title: "تأكيد استلام الطعام",
    description: "الضغط على زر تأكيد الاستلام في تفاصيل الوجبة",
  },
  rateFood: {
    title: "تقييم الطعام بعد الاستلام",
    description: "إضافة نجوم ووسوم وملاحظات على الوجبات",
  },
  reportFood: {
    title: "الإبلاغ عن الطعام",
    description: "إرسال بلاغ عن طعام تالف أو غير موجود",
  },
  viewMapAndBins: {
    title: "استعراض الخريطة والحاويات",
    description: "فتح الخريطة ومشاهدة مواقع الحاويات ومحتوياتها",
  },
  routeNavigation: {
    title: "تحديد المسار إلى الحاوية",
    description: "رسم المسار وتتبع الوصول المباشر للحاوية",
  },
  notifications: {
    title: "استقبال الإشعارات",
    description: "تفعيل تنبيهات الطعام القريب وإشعارات النظام",
  },
};

export interface AppSettingsRecord {
  searchRadiusKm: number;
  maxPendingDepositMinutes: number;
  autoReportThreshold: number;
  enableUserAccounts: boolean;
  maintenanceMode: boolean;
  safetyNoticeAr: string;
  featureAccess: FeatureAccessMap;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName: string;
  role: "super_admin" | "moderator";
  isActive: boolean;
}

export const FOOD_STATUS_LABELS_AR: Record<FoodItemStatus, string> = {
  pending_deposit: "بانتظار الإيداع",
  available: "متاح للاستلام",
  claimed: "تم الاستلام",
  expired: "انتهت الصلاحية",
  reported: "تم الإبلاغ عنه",
  deleted: "محذوف",
};

export const REPORT_REASON_LABELS_AR: Record<ReportReason, string> = {
  not_found: "غير موجود في الحاوية",
  spoiled: "طعام تالف",
  unsafe: "مخالفة سلامة غذائية",
  other: "أخرى",
};

export type PartnerType =
  | "restaurant"
  | "bakery"
  | "home_kitchen"
  | "supermarket"
  | "charity";

export const PARTNER_TYPE_LABELS_AR: Record<PartnerType, string> = {
  restaurant: "مطعم",
  bakery: "مخبز",
  home_kitchen: "أسرة منتجة",
  supermarket: "سوبرماركت",
  charity: "جمعية خيرية",
};

export interface PartnerRecord {
  id: string;
  name: string;
  type: PartnerType;
  city: string;
  neighborhood: string;
  binId: string | null;
  binName: string;
  dailyScheduleAr: string;
  phone: string;
  notes: string;
  isVerified: boolean;
  isActive: boolean;
  createdAt: string;
}

export type AuditAction = "create" | "update" | "delete" | "broadcast" | "resolve";

export type AuditResource =
  | "bin"
  | "food"
  | "report"
  | "category"
  | "banner"
  | "notification"
  | "settings"
  | "user"
  | "partner";

export const AUDIT_ACTION_LABELS_AR: Record<AuditAction, string> = {
  create: "إضافة",
  update: "تعديل",
  delete: "حذف",
  broadcast: "إرسال إشعار",
  resolve: "معالجة بلاغ",
};

export const AUDIT_RESOURCE_LABELS_AR: Record<AuditResource, string> = {
  bin: "حاوية",
  food: "إعلان طعام",
  report: "بلاغ",
  category: "تصنيف",
  banner: "بنر",
  notification: "إشعار",
  settings: "إعدادات",
  user: "مشرف",
  partner: "شريك موثّق",
};

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorName: string;
  actorRole: string;
  action: AuditAction;
  resource: AuditResource;
  resourceId: string;
  summary: string;
  createdAt: string;
}

export interface NeighborhoodHeatMetric {
  key: string;
  neighborhood: string;
  city: string;
  latitude: number;
  longitude: number;
  binCount: number;
  cooledBinCount: number;
  totalPublished: number;
  totalClaimed: number;
  availableNow: number;
  expiredCount: number;
  claimRate: number;
  demandScore: number;
}
