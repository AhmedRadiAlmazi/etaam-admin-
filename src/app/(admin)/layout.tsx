import type React from "react";
import { AdminLayoutShell } from "@/components/AdminShell";
import { requireAdminSession } from "@/lib/firebase/session";

export default async function AdminGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdminSession();
  return <AdminLayoutShell>{children}</AdminLayoutShell>;
}
