/**
 * Dynamic per-listing relationship resolver.
 * Never relies on fixed account roles ("donor" / "beneficiary");
 * computes a user's relationship to a specific shared listing from verified Firebase UID.
 *
 * Designed with a generic interface (`ownerUid`, `recipientUid`, `status`,
 * `claimedAt`, `expiresAt`) so v2.0 non-food sharing can reuse it directly.
 */

export type ListingRelationship = "owner" | "confirmedRecipient" | "viewer";

export type ListingStatus =
  | "pending_deposit"
  | "available"
  | "claimed"
  | "cancelled"
  | "withdrawn"
  | "expired"
  | "reported"
  | "deleted";

export const DEFAULT_POST_CLAIM_REPORT_WINDOW_MINUTES = 4320; // 72 hours

export interface ShareableListingSnapshot {
  ownerUid: string;
  recipientUid?: string | null;
  status: ListingStatus | string;
  claimedAt?: Date | null;
  expiresAt?: Date | null;
}

export interface ListingPermissions {
  relationship: ListingRelationship;
  canConfirmDeposit: boolean;
  canCancelBeforeDeposit: boolean;
  canWithdrawAfterDeposit: boolean;
  canClaim: boolean;
  canRate: boolean;
  canReport: boolean;
  canViewPendingDeposit: boolean;
  canViewWithdrawn: boolean;
}

export function resolveListingRelationship(
  listing: Pick<ShareableListingSnapshot, "ownerUid" | "recipientUid">,
  currentUid: string | null | undefined
): ListingRelationship {
  const uid = (currentUid ?? "").trim();
  if (!uid) return "viewer";
  if (listing.ownerUid && listing.ownerUid === uid) return "owner";
  if (listing.recipientUid && listing.recipientUid === uid) {
    return "confirmedRecipient";
  }
  return "viewer";
}

export function isWithinPostClaimReportWindow(
  claimedAt: Date | null | undefined,
  now: Date = new Date(),
  windowMinutes: number = DEFAULT_POST_CLAIM_REPORT_WINDOW_MINUTES
): boolean {
  if (!claimedAt || !(claimedAt instanceof Date) || Number.isNaN(claimedAt.getTime())) {
    return false;
  }
  const safeWindow =
    typeof windowMinutes === "number" && Number.isFinite(windowMinutes) && windowMinutes > 0
      ? windowMinutes
      : DEFAULT_POST_CLAIM_REPORT_WINDOW_MINUTES;
  return now.getTime() <= claimedAt.getTime() + safeWindow * 60_000;
}

export function isListingExpired(
  expiresAt: Date | null | undefined,
  now: Date = new Date()
): boolean {
  if (!expiresAt || !(expiresAt instanceof Date) || Number.isNaN(expiresAt.getTime())) {
    return false;
  }
  return now.getTime() >= expiresAt.getTime();
}

export function computeListingPermissions(
  listing: ShareableListingSnapshot,
  currentUid: string | null | undefined,
  options?: {
    now?: Date;
    postClaimReportWindowMinutes?: number;
    hasAlreadyRated?: boolean;
  }
): ListingPermissions {
  const now = options?.now ?? new Date();
  const windowMinutes =
    options?.postClaimReportWindowMinutes ??
    DEFAULT_POST_CLAIM_REPORT_WINDOW_MINUTES;
  const hasAlreadyRated = options?.hasAlreadyRated === true;

  const relationship = resolveListingRelationship(listing, currentUid);
  const expired = isListingExpired(listing.expiresAt, now);

  const isOwner = relationship === "owner";
  const isConfirmedRecipient = relationship === "confirmedRecipient";
  const isViewer = relationship === "viewer";

  return {
    relationship,
    canConfirmDeposit: isOwner && listing.status === "pending_deposit",
    canCancelBeforeDeposit: isOwner && listing.status === "pending_deposit",
    canWithdrawAfterDeposit: isOwner && listing.status === "available",
    canClaim: isViewer && listing.status === "available" && !expired,
    canRate:
      isConfirmedRecipient && listing.status === "claimed" && !hasAlreadyRated,
    canReport:
      (isViewer && listing.status === "available") ||
      (isConfirmedRecipient &&
        listing.status === "claimed" &&
        isWithinPostClaimReportWindow(listing.claimedAt, now, windowMinutes)),
    canViewPendingDeposit: isOwner,
    canViewWithdrawn: isOwner,
  };
}

const ALLOWED_TRANSITIONS: Record<string, Set<string>> = {
  pending_deposit: new Set(["available", "cancelled"]),
  available: new Set(["claimed", "withdrawn", "expired", "reported"]),
  claimed: new Set(),
  cancelled: new Set(),
  withdrawn: new Set(),
  expired: new Set(),
  reported: new Set(),
  deleted: new Set(),
};

export function isValidClientOrSystemTransition(
  fromStatus: string,
  toStatus: string
): boolean {
  const allowed = ALLOWED_TRANSITIONS[fromStatus];
  return Boolean(allowed && allowed.has(toStatus));
}

export interface ClaimedNotificationContent {
  dedupeKey: string;
  notificationType: "food_claimed";
  title: string;
  body: string;
  recipientUid: string;
  foodItemId: string;
  binId: string | null;
}

/**
 * Builds the privacy-safe owner notification for a claimed food item.
 * Guarantees NO recipient UID, deviceId, email, or name is ever included.
 */
export function buildClaimedOwnerNotification(params: {
  foodItemId: string;
  donorUid: string;
  foodTitle?: string | null;
  binId?: string | null;
}): ClaimedNotificationContent {
  const cleanTitle =
    typeof params.foodTitle === "string" && params.foodTitle.trim().length > 0
      ? params.foodTitle.trim()
      : "وجبتك";
  return {
    dedupeKey: `food_claimed_${params.foodItemId}`,
    notificationType: "food_claimed",
    title: "تم استلام وجبتك بحمد الله",
    body: `تم استلام "${cleanTitle}" بنجاح. جزاك الله خيراً على مساهمتك في حفظ النعمة.`,
    recipientUid: params.donorUid,
    foodItemId: params.foodItemId,
    binId: params.binId ?? null,
  };
}
