import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import type { InventoryStockItem } from "@/lib/stok";
import { createAdminClient } from "@/lib/supabase/admin";

export async function getInventoryStocks(): Promise<InventoryStockItem[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("stocks");

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("inventory_stocks")
    .select(
      "id, kode, nama, satuan, jumlah_stok, stok_minimum, catatan, updated_at",
    )
    .order("nama");

  if (error) {
    throw new Error(`Gagal memuat stok sparepart: ${error.message}`);
  }

  const { data: reservasi, error: reservasiError } = await admin
    .from("stock_reservations")
    .select("stock_id")
    .eq("status", "aktif");

  if (reservasiError) {
    throw new Error(`Gagal memuat reservasi stok: ${reservasiError.message}`);
  }

  const dipesan = new Map<string, number>();
  for (const row of reservasi ?? []) {
    dipesan.set(row.stock_id, (dipesan.get(row.stock_id) ?? 0) + 1);
  }

  return ((data ?? []) as InventoryStockItem[]).map((item) => ({
    ...item,
    jumlah_dipesan: dipesan.get(item.id) ?? 0,
  }));
}

export async function getStockByKode(
  kode: string,
): Promise<InventoryStockItem | null> {
  const stocks = await getInventoryStocks();
  return stocks.find((stock) => stock.kode === kode) ?? null;
}
