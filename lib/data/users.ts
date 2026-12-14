import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import type { UserRole } from "@/lib/auth";
import { getDefaultOrgId, orgCacheTag } from "@/lib/org";
import { createAdminClient } from "@/lib/supabase/admin";

export type ItStaffRecord = {
  id: string;
  nama: string;
};

export type AdminUserRecord = {
  id: string;
  nama: string;
  email: string;
  peran: UserRole;
  site_id: string | null;
};

export async function getItStaffList(
  orgId: string = getDefaultOrgId(),
): Promise<ItStaffRecord[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("users", orgCacheTag("users", orgId));

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("users")
    .select("id, nama, memberships!inner(org_id)")
    .eq("memberships.org_id", orgId)
    .eq("peran", "it")
    .order("nama");

  if (error) {
    throw new Error(`Gagal memuat daftar staf IT: ${error.message}`);
  }

  return (data ?? []).map(({ id, nama }) => ({ id, nama }));
}

export async function getAllUsersAdmin(
  orgId: string = getDefaultOrgId(),
): Promise<AdminUserRecord[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("users", orgCacheTag("users", orgId));

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("users")
    .select("id, nama, email, peran, site_id, memberships!inner(org_id)")
    .eq("memberships.org_id", orgId)
    .order("nama");

  if (error) {
    throw new Error(`Gagal memuat daftar pengguna: ${error.message}`);
  }

  return (data ?? []).map(({ id, nama, email, peran, site_id }) => ({
    id,
    nama,
    email,
    peran: peran as UserRole,
    site_id,
  }));
}
