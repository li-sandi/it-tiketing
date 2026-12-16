import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

// Batas jumlah lampiran per tiket, supaya Storage tidak bisa dihabiskan lewat
// satu tiket (audit 8 Des: "upload lampiran tanpa kuota").
export const MAX_LAMPIRAN_PER_TIKET = 15;

export async function lampiranMasihMuat(
  admin: SupabaseClient,
  ticketId: string,
): Promise<boolean> {
  const { count, error } = await admin
    .from("attachments")
    .select("id", { count: "exact", head: true })
    .eq("ticket_id", ticketId);
  if (error) {
    // Gagal tertutup: lebih baik menolak satu upload daripada tanpa batas.
    console.error("Gagal menghitung lampiran tiket:", error.message);
    return false;
  }
  return (count ?? 0) < MAX_LAMPIRAN_PER_TIKET;
}

export const PESAN_KUOTA_LAMPIRAN = `Tiket ini sudah mencapai batas ${MAX_LAMPIRAN_PER_TIKET} lampiran. Tulis keterangannya saja, atau hubungi IT.`;
