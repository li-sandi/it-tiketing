import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { checkSameOrigin } from "@/lib/csrf";
import { dispatchUsersNotification } from "@/lib/in-app-notifications";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { pesanErrorAman } from "@/lib/pesan-error";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { "Cache-Control": "no-store" };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

export async function POST(request: Request) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return jsonError("Belum login.", 401);

  const { data: profile } = await supabase
    .from("users")
    .select("peran, nama")
    .eq("id", user.id)
    .maybeSingle();

  if (
    profile?.peran !== "ga" &&
    profile?.peran !== "it" &&
    profile?.peran !== "admin"
  ) {
    return jsonError("Akses GA, IT, atau Admin diperlukan.", 403);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonError("Data permintaan tidak valid.", 400);
  }
  if (typeof payload !== "object" || payload === null) {
    return jsonError("Data permintaan tidak valid.", 400);
  }

  const record = payload as Record<string, unknown>;
  const stockKode =
    typeof record.stockKode === "string"
      ? record.stockKode.trim().toLowerCase()
      : "";
  if (!stockKode) {
    return jsonError("Kode sparepart wajib diisi.", 400);
  }

  let rawTicketIds: string[] | null = null;
  if (
    "ticketIds" in record &&
    record.ticketIds !== undefined &&
    record.ticketIds !== null
  ) {
    if (
      !Array.isArray(record.ticketIds) ||
      record.ticketIds.length === 0 ||
      record.ticketIds.length > 100 ||
      record.ticketIds.some(
        (id) => typeof id !== "string" || !UUID_PATTERN.test(id.trim()),
      )
    ) {
      return jsonError(
        "Daftar ID tiket tidak valid (1 sampai 100 UUID).",
        400,
      );
    }
    rawTicketIds = Array.from(
      new Set(record.ticketIds.map((id) => (id as string).trim())),
    );
  }

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return jsonError("Konfigurasi server tidak tersedia.", 500);
  }

  const { data: stockItem, error: stockErr } = await admin
    .from("inventory_stocks")
    .select("kode, nama, jumlah_stok, satuan")
    .eq("kode", stockKode)
    .maybeSingle();

  if (stockErr) return jsonError("Gagal memeriksa stok sparepart.", 500);
  if (!stockItem) return jsonError("Item stok tidak ditemukan.", 404);
  if (stockItem.jumlah_stok <= 0) {
    return jsonError(
      `Stok ${stockItem.nama} masih kosong (0 ${stockItem.satuan}). Tambah stok terlebih dahulu.`,
      400,
    );
  }

  // Dipulihkan sebanyak stok bebas (stok dikurangi yang sudah dipesan),
  // tiket terlama dulu. Tiap tiket yang dipulihkan langsung memesan 1 unit.
  const { data: restoredTickets, error: updateError } = await admin.rpc(
    "pulihkan_tiket_pengadaan",
    { p_kode: stockKode, p_ticket_ids: rawTicketIds },
  );

  if (updateError) {
    return jsonError(
      pesanErrorAman(updateError, "Gagal mengembalikan tiket ke antrian."),
      500,
    );
  }

  const restored = (restoredTickets ?? []) as {
    id: string;
    nomor_tiket: string;
    it_id: string | null;
  }[];
  if (restored.length === 0) {
    if (rawTicketIds && rawTicketIds.length > 0) {
      return NextResponse.json(
        {
          error:
            "Tidak ada tiket yang bisa dikembalikan. Stok bebas sudah habis dipesan tiket lain, atau tiket sudah tidak menunggu pengadaan.",
          skippedIds: rawTicketIds,
        },
        { status: 409, headers: NO_STORE },
      );
    }
    return NextResponse.json(
      { ok: true, restoredCount: 0 },
      { headers: NO_STORE },
    );
  }

  await admin.from("ticket_events").insert(
    restored.map((t) => ({
      ticket_id: t.id,
      aktor_id: user.id,
      jenis: "status",
      dari: "menunggu_pengadaan",
      ke: t.it_id ? "diproses" : "baru",
    })),
  );

  // Kabari IT pemegang tiket; semua IT hanya kalau ada tiket tanpa pemegang.
  const pemegang = new Set(restored.map((t) => t.it_id));
  const { data: semuaIt } = await admin
    .from("users")
    .select("id, telegram_id")
    .in("peran", ["it", "admin"]);
  const itUsers = pemegang.has(null)
    ? semuaIt
    : (semuaIt ?? []).filter((itUser) => pemegang.has(itUser.id));

  if (itUsers && itUsers.length > 0) {
    const ticketNumbers = restored
      .slice(0, 5)
      .map((t) => t.nomor_tiket)
      .join(", ");
    const suffix = restored.length > 5 ? ` (+${restored.length - 5} lainnya)` : "";
    await dispatchUsersNotification(
      itUsers.map((itUser) => ({
        userId: itUser.id,
        ticketId: restored[0]?.id ?? null,
        jenis: "stock_restored",
        judul: `Stok ${stockItem.nama} tersedia (${restored.length} tiket siap)`,
        pesan: `Stok ${stockItem.nama} kini ${stockItem.jumlah_stok} ${stockItem.satuan}. Tiket ${ticketNumbers}${suffix} bisa dilanjutkan.`,
        tautan: "/antrian",
        telegramId: itUser.telegram_id,
      })),
    );
  }

  revalidateTag("stocks", { expire: 0 });
  revalidatePath("/antrian");
  revalidatePath("/stok");
  revalidatePath("/dashboard");

  const restoredIds = restored.map((t) => t.id);
  const restoredIdSet = new Set(restoredIds);
  const skippedIds = rawTicketIds
    ? rawTicketIds.filter((id) => !restoredIdSet.has(id))
    : [];

  return NextResponse.json(
    {
      ok: true,
      restoredCount: restored.length,
      restoredIds,
      ...(skippedIds.length > 0 ? { skippedIds } : {}),
    },
    { headers: NO_STORE },
  );
}
