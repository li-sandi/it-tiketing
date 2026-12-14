import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { getDefaultOrgId, orgCacheTag } from "@/lib/org";
import { createAdminClient } from "@/lib/supabase/admin";

export type SiteRecord = {
  id: string;
  nama: string;
  jumlah_user: number;
  punya_it: boolean;
  aktif: boolean;
};

export async function getActiveSites(
  orgId: string = getDefaultOrgId(),
): Promise<SiteRecord[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("sites", orgCacheTag("sites", orgId));

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("sites")
    .select("id, nama, jumlah_user, punya_it, aktif")
    .eq("org_id", orgId)
    .eq("aktif", true)
    .order("nama");

  if (error) {
    throw new Error(`Gagal memuat daftar site aktif: ${error.message}`);
  }

  return (data ?? []) as SiteRecord[];
}

export async function getAllSites(
  orgId: string = getDefaultOrgId(),
): Promise<SiteRecord[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("sites", orgCacheTag("sites", orgId));

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("sites")
    .select("id, nama, jumlah_user, punya_it, aktif")
    .eq("org_id", orgId)
    .order("nama");

  if (error) {
    throw new Error(`Gagal memuat semua site: ${error.message}`);
  }

  return (data ?? []) as SiteRecord[];
}

export async function getSiteById(
  id: string,
  orgId: string = getDefaultOrgId(),
): Promise<SiteRecord | null> {
  const sites = await getAllSites(orgId);
  return sites.find((site) => site.id === id) ?? null;
}
