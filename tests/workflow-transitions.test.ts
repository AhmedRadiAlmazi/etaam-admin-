import assert from "node:assert/strict";
import test from "node:test";
import {
  buildClaimedOwnerNotification,
  computeListingPermissions,
  DEFAULT_POST_CLAIM_REPORT_WINDOW_MINUTES,
  isValidClientOrSystemTransition,
  isWithinPostClaimReportWindow,
  resolveListingRelationship,
} from "../src/lib/services/listing-relationship.service.ts";

test("resolveListingRelationship classifies owner, confirmedRecipient, and viewer dynamically", () => {
  const itemA = { ownerUid: "user_1", recipientUid: "user_2" };
  const itemB = { ownerUid: "user_2", recipientUid: "user_1" };

  assert.equal(resolveListingRelationship(itemA, "user_1"), "owner");
  assert.equal(resolveListingRelationship(itemA, "user_2"), "confirmedRecipient");
  assert.equal(resolveListingRelationship(itemA, "user_3"), "viewer");
  assert.equal(resolveListingRelationship(itemA, null), "viewer");

  // Same user can be owner on itemA and confirmedRecipient on itemB
  assert.equal(resolveListingRelationship(itemB, "user_1"), "confirmedRecipient");
  assert.equal(resolveListingRelationship(itemB, "user_2"), "owner");
});

test("owner permissions: deposit/cancel before deposit, safe withdraw after deposit, no claim/rate/report", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  const expiresAt = new Date("2026-12-22T16:00:00Z");

  const pending = computeListingPermissions(
    { ownerUid: "owner_1", status: "pending_deposit", expiresAt },
    "owner_1",
    { now }
  );
  assert.equal(pending.relationship, "owner");
  assert.equal(pending.canConfirmDeposit, true);
  assert.equal(pending.canCancelBeforeDeposit, true);
  assert.equal(pending.canWithdrawAfterDeposit, false);
  assert.equal(pending.canClaim, false);
  assert.equal(pending.canRate, false);
  assert.equal(pending.canReport, false);

  const available = computeListingPermissions(
    { ownerUid: "owner_1", status: "available", expiresAt },
    "owner_1",
    { now }
  );
  assert.equal(available.canConfirmDeposit, false);
  assert.equal(available.canCancelBeforeDeposit, false);
  assert.equal(available.canWithdrawAfterDeposit, true);
  assert.equal(available.canClaim, false);
  assert.equal(available.canRate, false);
  assert.equal(available.canReport, false);
});

test("viewer permissions: cannot rate before claim, cannot claim expired item, can report available", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  const activeExpiry = new Date("2026-12-22T15:00:00Z");
  const expiredExpiry = new Date("2026-12-22T11:00:00Z");

  const active = computeListingPermissions(
    { ownerUid: "owner_1", status: "available", expiresAt: activeExpiry },
    "viewer_1",
    { now }
  );
  assert.equal(active.relationship, "viewer");
  assert.equal(active.canClaim, true);
  assert.equal(active.canRate, false);
  assert.equal(active.canReport, true);

  const expired = computeListingPermissions(
    { ownerUid: "owner_1", status: "available", expiresAt: expiredExpiry },
    "viewer_1",
    { now }
  );
  assert.equal(expired.canClaim, false);
  assert.equal(expired.canRate, false);
});

test("confirmedRecipient permissions: single rating and configurable 72h post-claim report window", () => {
  assert.equal(DEFAULT_POST_CLAIM_REPORT_WINDOW_MINUTES, 4320);
  const claimedAt = new Date("2026-12-22T10:00:00Z");
  const insideWindow = new Date("2026-12-24T10:00:00Z"); // +48h (inside 72h)
  const outsideWindow = new Date("2026-12-25T11:00:00Z"); // +73h (outside 72h)

  assert.equal(
    isWithinPostClaimReportWindow(
      claimedAt,
      insideWindow,
      DEFAULT_POST_CLAIM_REPORT_WINDOW_MINUTES
    ),
    true
  );
  assert.equal(
    isWithinPostClaimReportWindow(
      claimedAt,
      outsideWindow,
      DEFAULT_POST_CLAIM_REPORT_WINDOW_MINUTES
    ),
    false
  );

  const canRateFirst = computeListingPermissions(
    {
      ownerUid: "owner_1",
      recipientUid: "rec_1",
      status: "claimed",
      claimedAt,
    },
    "rec_1",
    { now: insideWindow, hasAlreadyRated: false }
  );
  assert.equal(canRateFirst.relationship, "confirmedRecipient");
  assert.equal(canRateFirst.canRate, true);
  assert.equal(canRateFirst.canReport, true);
  assert.equal(canRateFirst.canClaim, false);

  const alreadyRatedAndOutsideWindow = computeListingPermissions(
    {
      ownerUid: "owner_1",
      recipientUid: "rec_1",
      status: "claimed",
      claimedAt,
    },
    "rec_1",
    { now: outsideWindow, hasAlreadyRated: true }
  );
  assert.equal(alreadyRatedAndOutsideWindow.canRate, false);
  assert.equal(alreadyRatedAndOutsideWindow.canReport, false);
});

test("state-transition matrix allows only valid lifecycle transitions", () => {
  assert.equal(isValidClientOrSystemTransition("pending_deposit", "available"), true);
  assert.equal(isValidClientOrSystemTransition("pending_deposit", "cancelled"), true);
  assert.equal(isValidClientOrSystemTransition("pending_deposit", "deleted"), false);
  assert.equal(isValidClientOrSystemTransition("available", "claimed"), true);
  assert.equal(isValidClientOrSystemTransition("available", "withdrawn"), true);
  assert.equal(isValidClientOrSystemTransition("available", "expired"), true);
  assert.equal(isValidClientOrSystemTransition("available", "reported"), true);

  // Terminal states cannot transition
  assert.equal(isValidClientOrSystemTransition("claimed", "available"), false);
  assert.equal(isValidClientOrSystemTransition("cancelled", "available"), false);
  assert.equal(isValidClientOrSystemTransition("withdrawn", "available"), false);
  assert.equal(isValidClientOrSystemTransition("expired", "claimed"), false);
  assert.equal(isValidClientOrSystemTransition("pending_deposit", "claimed"), false);
});

test("buildClaimedOwnerNotification is idempotent and contains zero recipient PII", () => {
  const notif = buildClaimedOwnerNotification({
    foodItemId: "item_abc123",
    donorUid: "owner_uid_1",
    foodTitle: "وجبة غداء منزلية",
    binId: "bin_1",
  });

  assert.equal(notif.dedupeKey, "food_claimed_item_abc123");
  assert.equal(notif.notificationType, "food_claimed");
  assert.equal(notif.recipientUid, "owner_uid_1");
  assert.equal(notif.foodItemId, "item_abc123");
  assert.equal(notif.binId, "bin_1");

  const serialized = JSON.stringify(notif);
  assert.equal(serialized.includes("claimedByUid"), false);
  assert.equal(serialized.includes("deviceId"), false);
  assert.equal(serialized.includes("email"), false);
});
