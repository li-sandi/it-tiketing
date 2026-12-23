import "server-only";

import type { InsidenMassal } from "@/lib/insiden-massal";
import { notifTiketDigabung } from "@/lib/notifikasi";
import type { createAdminClient } from "@/lib/supabase/admin";

/**
 * Gabungkan tiket yang baru dibuat ke tiket induk gangguan massal.
 * Gagal menggabung tidak menggagalkan laporan: tiketnya tetap ada di antrian
 * seperti biasa. Mengembalikan nomor tiket induk bila berhasil.
 */
export async function gabungkanKeInsiden(
  admin: ReturnType<typeof createAdminClient>,
  insiden: InsidenMassal,
  ticketId: string,
): Promise<string | null> {
  if (!insiden.aktif || !insiden.induk_id || insiden.induk_id === ticketId) {
    return null;
  }

  const { error } = await admin.rpc("merge_tickets", {
    p_parent_id: insiden.induk_id,
    p_child_ids: [ticketId],
    p_actor_id: insiden.diaktifkan_oleh,
  });
  if (error) {
    console.error("Gagal menggabung laporan ke tiket induk gangguan:", error.message);
    return null;
  }

  const nomorInduk = insiden.nomor_induk ?? "induk";
  await notifTiketDigabung([ticketId], nomorInduk).catch((err) =>
    console.error("Notifikasi tiket digabung gagal:", err),
  );
  return nomorInduk;
}
