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
  expiryPolicyEnabled: boolean;
  safetyGuidelinesAr: string;
  sortOrder: number;
  isActive: boolean;
}

export type ExpiryPolicySource = "custom" | "category" | "system_default";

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
  depositedAt?: string;
  expiresAt: string;
  expiredAt?: string;
  customExpiryMinutes?: number | null;
  appliedExpiryMinutes?: number | null;
  expiryPolicySource?: ExpiryPolicySource;
  reportCount: number;
  donorUid: string;
  donorDeviceId: string;
  donorDisplayName: string;
  donorHasAccount: boolean;
  ratingCount: number;
  averageRating: number;
}

export interface DeviceSessionRecord {
  deviceId: string;
  uid: string;
  deviceModel: string;
  platform: string;
  hasAccount: boolean;
  firstInstalledAt: string;
  lastActiveAt: string;
}

export interface DeviceRecord {
  deviceId: string;
  uid: string;
  email: string;
  deviceModel: string;
  hasAccount: boolean;
  platform: string;
  notificationsEnabled: boolean;
  donorDisplayName: string;
  lastKnownGeohash5: string | null;
  firstInstalledAt: string;
  lastActiveAt: string;
  publishedCount: number;
  claimedCount: number;
  isBanned?: boolean;
  bannedUntil?: string | null;
  banReason?: string;
  linkedDevices?: DeviceSessionRecord[];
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

export type BannerImageFit = "blur" | "indigo" | "cover";

export interface BannerRecord {
  id: string;
  title: string;
  body: string;
  badge: string;
  colorTheme: "emerald" | "cyan" | "amber";
  imageUrl: string;
  imageFit?: BannerImageFit;
  isActive: boolean;
  sortOrder: number;
  isAd?: boolean;
  advertiserName?: string;
  details?: string;
  locationText?: string;
  latitude?: number | null;
  longitude?: number | null;
  whatsapp?: string;
  phone?: string;
  actionUrl?: string;
  actionLabel?: string;
  startAt?: string | null;
  endAt?: string | null;
  impressionsCount?: number;
  clicksCount?: number;
  whatsappClicks?: number;
  phoneClicks?: number;
  mapClicks?: number;
  linkClicks?: number;
  postContractImpressions?: number;
  postContractClicks?: number;
}

export interface NotificationRecord {
  id: string;
  type:
    | "new_food_nearby"
    | "food_expiring"
    | "system"
    | "violation_warning"
    | "restoration_apology";
  title: string;
  body: string;
  binId: string | null;
  foodItemId: string | null;
  recipientUid: string | null;
  targetGeohashPrefix: string | null;
  radiusKm: number;
  isActive: boolean;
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

export type HeartfeltMessageKey =
  | "onPublishFood"
  | "onConfirmDeposit"
  | "onClaimFood"
  | "onRateFood"
  | "onStartRoute"
  | "onReportFood"
  | "onDailyWelcome"
  | "onRestorePost"
  | "onDeleteViolation";

export interface HeartfeltMessageTemplate {
  enabled: boolean;
  title: string;
  body: string;
}

export type HeartfeltMessagesMap = Record<
  HeartfeltMessageKey,
  HeartfeltMessageTemplate
>;

export const HEARTFELT_MESSAGE_META_AR: Record<
  HeartfeltMessageKey,
  { label: string; triggerHint: string; tone: "warm" | "success" | "danger" }
> = {
  onPublishFood: {
    label: "عند نشر وجبة جديدة",
    triggerHint: "تظهر للمتبرع فور حفظ بيانات الوجبة قبل الإيداع",
    tone: "warm",
  },
  onConfirmDeposit: {
    label: "عند تأكيد وضع الطعام في الحاوية",
    triggerHint: "تظهر للمتبرع فور تأكيد الإيداع وإتاحة الطعام للقريبين",
    tone: "success",
  },
  onClaimFood: {
    label: "عند استلام وجبة (للمستفيد)",
    triggerHint: "تظهر للمستفيد بكل لطف وكرامة بعد تأكيد الاستلام",
    tone: "warm",
  },
  onRateFood: {
    label: "عند تقييم وجبة",
    triggerHint: "تظهر للمستخدم بعد إرسال تقييمه للوجبة",
    tone: "warm",
  },
  onStartRoute: {
    label: "عند بدء التوجه لحاوية على الخريطة",
    triggerHint: "تظهر عند الضغط على تحديد المسار إلى إحدى الحاويات",
    tone: "warm",
  },
  onReportFood: {
    label: "عند إرسال بلاغ سلامة",
    triggerHint: "تظهر شاكرةً للمستخدم حرصه على سلامة الطعام",
    tone: "warm",
  },
  onDailyWelcome: {
    label: "رسالة الترحيب اليومية اللطيفة",
    triggerHint: "تظهر مرة واحدة فقط في اليوم وقابلة للإغلاق والتعطيل",
    tone: "warm",
  },
  onRestorePost: {
    label: "إشعار الاعتذار عند استعادة منشور",
    triggerHint: "يُرسل للناشر تلقائياً عند استعادة منشور محذوف (يدعم {title})",
    tone: "success",
  },
  onDeleteViolation: {
    label: "إشعار التحذير عند حذف منشور مخالف",
    triggerHint: "يُرسل بلون الخطر للناشر عند حذف منشور مخالف (يدعم {title})",
    tone: "danger",
  },
};

export const DEFAULT_HEARTFELT_MESSAGES: HeartfeltMessagesMap = {
  onPublishFood: {
    enabled: true,
    title: "🌿✨ بارك الله في كرمك وعطائك",
    body: "خطوتك اللطيفة هذه قد تُسعد قلباً ينتظر رزقه اليوم 🤍 — تبقّى فقط وضع الوجبة في الحاوية وتأكيد الإيداع 📦.",
  },
  onConfirmDeposit: {
    enabled: true,
    title: "✨🤍 جزاك الله خيراً يا صاحب القلب الطيب",
    body: "أصبحت وجبتك الآن نوراً ومصدر رزق لمن يحتاجها في الحي 🍽️💛. شكراً لعطائك الكريم!",
  },
  onClaimFood: {
    enabled: true,
    title: "🤍🍽️ بالعافية والهناء على قلبك",
    body: "هذا رزقك ساقه الله إليك بكل محبة وكرامة 🌿✨، نسأل الله أن يبارك لك فيه.",
  },
  onRateFood: {
    enabled: true,
    title: "⭐💐 شكراً لذوقك وكلمتك الطيبة",
    body: "تقييمك اللطيف يُسعد المتبرع ويشجعه على الاستمرار في الخير وحفظ النعمة 🤍.",
  },
  onStartRoute: {
    enabled: true,
    title: "🗺️🌿 رافقتك السلامة في طريقك",
    body: "خطواتك نحو حفظ النعمة مباركة ✨، نتمنى لك وصولاً سهلاً وآمناً.",
  },
  onReportFood: {
    enabled: true,
    title: "🛡️🙏 شكراً لحرصك وأمانتك",
    body: "مساهمتك القيّمة تحمي الجميع وتحفظ جودة النعمة في حاويات إطعام 💚.",
  },
  onDailyWelcome: {
    enabled: true,
    title: "🌸☀️ أهلاً بك في إطعام",
    body: "وجودك معنا يصنع فرقاً حقيقياً في حفظ النعمة وإدخال السرور على القلوب 🤍✨.",
  },
  onRestorePost: {
    enabled: true,
    title: "💐🤍 نعتذر منك بصدق — تمت استعادة منشورك",
    body: "نعتذر عن الحذف بالخطأ 🙏 تمت استعادة منشورك «{title}» بعد المراجعة وأصبح متاحاً مجدداً ✨. شاكرين لك عطاءك وتفهمك 🌿.",
  },
  onDeleteViolation: {
    enabled: true,
    title: "🚨⚠️ تحذير مخالفة: تم حذف منشورك",
    body: "⛔ تم حذف منشورك «{title}» لمخالفته سياسات وقوانين منصة إطعام. يُرجى الالتزام بنشر الأطعمة الحقيقية فقط، وفي حال تكرار المخالفة سيتم حظرك نهائياً من التطبيق 🔒.",
  },
};

export interface SupportSettings {
  enabled: boolean;
  disabledMessageAr: string;
  allowGuestMessages: boolean;
  guestMessageLimit: number;
  welcomeMessageAr: string;
}

export const DEFAULT_SUPPORT_SETTINGS: SupportSettings = {
  enabled: true,
  disabledMessageAr:
    "خدمة العملاء متوقفة مؤقتاً للصيانة، سنعود للرد عليكم في أقرب وقت ممكن 🤍.",
  allowGuestMessages: true,
  guestMessageLimit: 5,
  welcomeMessageAr:
    "أهلاً بك في خدمة عملاء إطعام 🌿 يسعدنا مساعدتك والإجابة على استفساراتك في أي وقت.",
};

export type SupportChatStatus = "open" | "resolved";

export interface SupportChatRecord {
  id: string; // Hardware deviceId (`hw_...`) or UUID
  deviceId: string;
  userUid: string;
  userDisplayName: string;
  userEmail: string;
  hasAccount: boolean;
  platform: string;
  deviceModel: string;
  status: SupportChatStatus;
  guestMessageCount: number;
  lastMessageText: string;
  lastMessageAt: string;
  lastMessageSender: "user" | "admin" | "system";
  unreadByAdmin: number;
  unreadByUser: number;
  createdAt: string;
  updatedAt: string;
}

export interface SupportMessageRecord {
  id: string;
  chatId: string;
  senderRole: "user" | "admin" | "system";
  senderUid: string;
  senderName: string;
  text: string;
  imageUrl: string;
  createdAt: string;
}

export interface AppSettingsRecord {
  searchRadiusKm: number;
  maxPendingDepositMinutes: number;
  defaultFoodExpiryMinutes: number;
  postClaimReportWindowMinutes: number;
  autoReportThreshold: number;
  enableUserAccounts: boolean;
  maintenanceMode: boolean;
  safetyNoticeAr: string;
  featureAccess: FeatureAccessMap;
  heartfeltMessages?: HeartfeltMessagesMap;
  supportSettings?: SupportSettings;
}

export type BackgroundJobType = "notification" | "expiration";
export type BackgroundJobStatus = "pending" | "succeeded" | "failed";

export interface BackgroundJobRecord {
  id: string;
  type: BackgroundJobType;
  dedupeKey: string;
  status: BackgroundJobStatus;
  attempts: number;
  maxAttempts: number;
  lastError: string;
  foodItemId: string | null;
  binId: string | null;
  summary: string;
  nextRetryAt: string | null;
  createdAt: string;
  updatedAt: string;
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
  | "partner"
  | "support"
  | "expiration";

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
  support: "خدمة العملاء",
  expiration: "سياسة الصلاحية",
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
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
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
