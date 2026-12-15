import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import {
  OPEN_STATUSES,
  summarizeQueue,
  type PublicQueueSummary,
  type QueueTicketRow,
} from "@/lib/antrian-publik";
import { buildStaffBoard, type StaffBoardEntry } from "@/lib/papan-petugas";
import { createAdminClient } from "@/lib/supabase/admin";

type Kategori = { grup: string | null };

type RawRow = {
  status: string;
  nomor_tiket: string;
  prioritas: string | null;
  it_id: string | null;
  categories: Kategori | Kategori[] | null;
};

export type PublicItBoard = PublicQueueSummary & {
  petugas: StaffBoardEntry[];
  diperbaruiPada: string;
};

/**
 * Data papan tim IT untuk halaman publik. Kolom tiket yang diambil hanya status,
 * nomor tiket, prioritas, petugas (it_id), dan grup kategori; id petugas dipakai di server untuk
 * mencocokkan nama dan tidak ikut dikembalikan. Di-cache sekitar 1 menit.
 */
export async function getPublicQueueSummary(): Promise<PublicItBoard> {
  "use cache";
  cacheLife("minutes");
  cacheTag("queue-summary");

  const admin = createAdminClient();
  const [ticketsRes, staffRes] = await Promise.all([
    admin
      .from("tickets")
      .select("status, nomor_tiket, prioritas, it_id, categories(grup)")
      .in("status", [...OPEN_STATUSES])
      .is("digabung_ke_id", null)
      .limit(2000),
    admin.from("users").select("id, nama, peran").in("peran", ["it", "admin"]),
  ]);

  if (ticketsRes.error) {
    throw new Error(`Gagal memuat ringkasan antrian: ${ticketsRes.error.message}`);
  }
  if (staffRes.error) {
    throw new Error(`Gagal memuat daftar petugas IT: ${staffRes.error.message}`);
  }

  const raw = ((ticketsRes.data ?? []) as RawRow[]).map((row) => ({
    row,
    kategori: Array.isArray(row.categories) ? row.categories[0] : row.categories,
  }));

  const rows: QueueTicketRow[] = raw.map(({ row, kategori }) => ({
    status: row.status,
    prioritas: row.prioritas,
    grup: kategori?.grup ?? null,
  }));

  const users = (staffRes.data ?? []) as Array<{ id: string; nama: string; peran: string }>;
  // Petugas IT selalu tampil; admin hanya kalau sedang memegang tiket.
  const staff = users.filter((u) => u.peran === "it");
  const namaLain = new Map(users.map((u) => [u.id, u.nama]));

  const petugas = buildStaffBoard(
    staff.map(({ id, nama }) => ({ id, nama })),
    raw.map(({ row, kategori }) => ({
      status: row.status,
      itId: row.it_id,
      nomor: row.nomor_tiket,
    })),
    namaLain,
  );

  return {
    ...summarizeQueue(rows),
    petugas,
    diperbaruiPada: new Date().toISOString(),
  };
}
