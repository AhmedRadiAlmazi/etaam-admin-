import { FieldValue, Timestamp } from "firebase-admin/firestore";
import {
  deleteR2Object,
  getR2Config,
  type MediaVisibility,
} from "../storage/r2.client.ts";

export interface OrphanCleanupResult {
  skipped: boolean;
  scanned: number;
  deleted: number;
  failed: number;
}

/**
 * Cleans up abandoned `pending` media uploads older than `olderThanHours` (default 4h)
 * from Cloudflare R2 and marks their tickets as `deleted_orphan`.
 * Safe no-op when R2 is not configured.
 */
export async function cleanupOrphanMediaUploads(
  db: FirebaseFirestore.Firestore,
  options?: { olderThanHours?: number; maxBatch?: number }
): Promise<OrphanCleanupResult> {
  const r2Config = getR2Config();
  if (!r2Config) {
    return { skipped: true, scanned: 0, deleted: 0, failed: 0 };
  }

  const olderThanHours = options?.olderThanHours ?? 4;
  const maxBatch = options?.maxBatch ?? 50;
  const cutoff = Timestamp.fromMillis(
    Date.now() - olderThanHours * 60 * 60 * 1000
  );

  const snap = await db
    .collection("media_uploads")
    .where("status", "==", "pending")
    .where("createdAt", "<=", cutoff)
    .limit(maxBatch)
    .get();

  let deleted = 0;
  let failed = 0;

  for (const doc of snap.docs) {
    const data = doc.data() ?? {};
    const visibility = (
      data.visibility === "private" ? "private" : "public"
    ) as MediaVisibility;
    const objectKey = String(data.objectKey ?? "");
    if (!objectKey) continue;

    try {
      await deleteR2Object({
        config: r2Config,
        visibility,
        objectKey,
      });
      await doc.ref.update({
        status: "deleted_orphan",
        deletedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      deleted += 1;
    } catch {
      failed += 1;
    }
  }

  return {
    skipped: false,
    scanned: snap.size,
    deleted,
    failed,
  };
}
