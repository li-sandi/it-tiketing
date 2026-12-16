import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

// Aturan retensi (audit 8 Des: "retensi hampir nol"). Sengaja konservatif:
// hanya data notifikasi lama dan password remote yang sudah kedaluwarsa.
// Tiket, riwayat tiket, komentar, dan log audit admin TIDAK dihapus.
export const RETENSI = {
  notifikasiDibacaHari: 90,
  notifikasiBelumDibacaHari: 180,
  logPengirimanHari: 180,
} as const;

function hariLalu(hari: number, now: number): string {
  return new Date(now - hari * 24 * 60 * 60 * 1000).toISOString();
}

export type HasilRetensi = {
  notifikasiDihapus: number;
  logDihapus: number;
  passwordDikosongkan: number;
  galat: string[];
};

export async function bersihkanDataLama(now = Date.now()): Promise<HasilRetensi> {
  const admin = createAdminClient();
  const hasil: HasilRetensi = {
    notifikasiDihapus: 0,
    logDihapus: 0,
    passwordDikosongkan: 0,
    galat: [],
  };

  const dibaca = await admin
    .from("in_app_notifications")
    .delete({ count: "exact" })
    .eq("dibaca", true)
    .lt("dibuat_pada", hariLalu(RETENSI.notifikasiDibacaHari, now));
  if (dibaca.error) hasil.galat.push(`notifikasi dibaca: ${dibaca.error.message}`);
  hasil.notifikasiDihapus += dibaca.count ?? 0;

  const lama = await admin
    .from("in_app_notifications")
    .delete({ count: "exact" })
    .lt("dibuat_pada", hariLalu(RETENSI.notifikasiBelumDibacaHari, now));
  if (lama.error) hasil.galat.push(`notifikasi lama: ${lama.error.message}`);
  hasil.notifikasiDihapus += lama.count ?? 0;

  const log = await admin
    .from("notification_logs")
    .delete({ count: "exact" })
    .lt("created_at", hariLalu(RETENSI.logPengirimanHari, now));
  if (log.error) hasil.galat.push(`log pengiriman: ${log.error.message}`);
  hasil.logDihapus = log.count ?? 0;

  // Password remote yang sudah lewat masa berlaku tidak perlu disimpan lagi.
  const pw = await admin
    .from("remote_credentials")
    .update({ password_terenkripsi: null }, { count: "exact" })
    .not("password_terenkripsi", "is", null)
    .lt("kedaluwarsa_pada", new Date(now).toISOString());
  if (pw.error) hasil.galat.push(`password kedaluwarsa: ${pw.error.message}`);
  hasil.passwordDikosongkan = pw.count ?? 0;

  return hasil;
}
