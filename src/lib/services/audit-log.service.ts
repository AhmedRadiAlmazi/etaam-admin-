import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore } from "@/lib/firebase/admin";
import type { AuditAction, AuditResource } from "@/types";

export interface LogAdminActionParams {
  admin: { uid: string; role: string };
  action: AuditAction;
  resource: AuditResource;
  resourceId?: string;
  summary: string;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
}

/**
 * Records an immutable admin audit log entry in Firestore `audit_logs`.
 * Best-effort: never throws or blocks the primary admin mutation.
 */
export async function logAdminAction({
  admin,
  action,
  resource,
  resourceId = "",
  summary,
  previousValue = null,
  newValue = null,
}: LogAdminActionParams): Promise<void> {
  try {
    const db = getAdminFirestore();
    if (!db) return;

    let actorEmail = "";
    let actorName = "";
    try {
      const adminDoc = await db.collection("admin_users").doc(admin.uid).get();
      if (adminDoc.exists) {
        actorEmail = String(adminDoc.data()?.email ?? "");
        actorName = String(adminDoc.data()?.displayName ?? "");
      }
    } catch {
      // Fall back to uid only
    }

    await db.collection("audit_logs").add({
      actorUid: admin.uid,
      actorEmail,
      actorName: actorName || actorEmail || admin.uid,
      actorRole: admin.role,
      action,
      resource,
      resourceId,
      summary,
      ...(previousValue !== null ? { previousValue } : {}),
      ...(newValue !== null ? { newValue } : {}),
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch (err) {
    console.warn("[audit_logs] Failed to record admin action:", err);
  }
}
