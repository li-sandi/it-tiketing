import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import {
  OPEN_STATUSES,
  summarizeQueue,
  type PublicQueueSummary,
  type QueueTicketRow,
} from "@/lib/antrian-publik";
import { createAdminClient } from "@/lib/supabase/admin";

type RawRow = {
  status: string;
  prioritas: string | null;
  categories: { grup: string | null } | Array<{ grup: string | null }> | null;
};

/**
 * Ringkasan antrian untuk halaman publik. Hanya kolom status, prioritas, dan
 * grup kategori yang diambil, jadi data pribadi tidak pernah keluar dari server.
 * Di-cache beberapa menit supaya halaman publik tidak membebani database.
 */
export async function getPublicQueueSummary(): Promise<
  PublicQueueSummary & { diperbaruiPada: string }
> {
  "use cache";
  cacheLife("minutes");
  cacheTag("queue-summary");

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("tickets")
    .select("status, prioritas, categories(grup)")
    .in("status", [...OPEN_STATUSES])
    .is("digabung_ke_id", null)
    .limit(2000);

  if (error) {
    throw new Error(`Gagal memuat ringkasan antrian: ${error.message}`);
  }

  const rows: QueueTicketRow[] = ((data ?? []) as RawRow[]).map((row) => {
    const kategori = Array.isArray(row.categories)
      ? row.categories[0]
      : row.categories;
    return {
      status: row.status,
      prioritas: row.prioritas,
      grup: kategori?.grup ?? null,
    };
  });

  return { ...summarizeQueue(rows), diperbaruiPada: new Date().toISOString() };
}
