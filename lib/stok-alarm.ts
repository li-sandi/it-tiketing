import "server-only";

import { dispatchUsersNotification } from "@/lib/in-app-notifications";
import { createAdminClient } from "@/lib/supabase/admin";
import { escapeHtml } from "@/lib/telegram";

export type StockMovementResult = {
  kode: string;
  nama: string;
  satuan: string;
  stok_sebelum: number;
  stok_sesudah: number;
  stok_minimum: number;
};

/** Alarm hanya saat stok baru saja turun melewati batas minimum (tidak berulang). */
export function crossedMinimum(result: StockMovementResult): boolean {
  return result.stok_sebelum > result.stok_minimum && result.stok_sesudah <= result.stok_minimum;
}

export async function kirimAlarmStokMenipis(result: StockMovementResult): Promise<void> {
  if (!crossedMinimum(result)) return;
  const admin = createAdminClient();
  const { data: recipients, error } = await admin
    .from("users")
    .select("id, telegram_id")
    .in("peran", ["ga", "admin"]);
  if (error) {
    console.error("Gagal mencari penerima alarm stok:", error.message);
    return;
  }
  const habis = result.stok_sesudah <= 0;
  const judul = habis ? `Stok ${result.nama} habis` : `Stok ${result.nama} menipis`;
  const pesan = `Sisa ${result.stok_sesudah} ${result.satuan} (batas minimum ${result.stok_minimum}). Mohon segera diadakan.`;
  await dispatchUsersNotification(
    (recipients ?? []).map((user) => ({
      userId: user.id,
      jenis: "stok_menipis",
      judul,
      pesan,
      tautan: "/stok",
      telegramId: user.telegram_id,
      telegramHtml: `📦 <b>${escapeHtml(judul)}</b>\n${escapeHtml(pesan)}`,
    })),
  );
}
