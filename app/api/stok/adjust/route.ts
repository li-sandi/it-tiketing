import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkSameOrigin } from "@/lib/csrf";
import { kirimAlarmStokMenipis } from "@/lib/stok-alarm";
import { createClient } from "@/lib/supabase/server";
import { pesanErrorAman } from "@/lib/pesan-error";

const ALLOWED_ROLES = new Set(["ga", "it", "admin"]);
const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE_HEADERS });
}

export async function POST(request: NextRequest) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonError("Autentikasi diperlukan.", 401);
  }

  const { data: profile } = await supabase
    .from("users")
    .select("id, peran")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !ALLOWED_ROLES.has(profile.peran)) {
    return jsonError(
      "Hanya GA, IT, atau Admin yang dapat memperbarui stok.",
      403,
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonError("Body request tidak valid.", 400);
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return jsonError("Body request tidak valid.", 400);
  }

  const body = payload as Record<string, unknown>;
  const kode = typeof body.kode === "string" ? body.kode.trim() : "";

  if (
    !kode ||
    typeof body.delta !== "number" ||
    !Number.isSafeInteger(body.delta) ||
    body.delta === 0
  ) {
    return jsonError(
      "Kode sparepart dan jumlah perubahan stok tidak valid.",
      400,
    );
  }
  const delta = body.delta;

  const jenis =
    body.jenis === undefined
      ? delta > 0
        ? "masuk"
        : "keluar"
      : body.jenis;

  if (jenis !== "masuk" && jenis !== "keluar" && jenis !== "penyesuaian") {
    return jsonError("Jenis mutasi tidak valid.", 400);
  }

  let ticketId: string | null = null;
  if (
    "ticketId" in body &&
    body.ticketId !== undefined &&
    body.ticketId !== null &&
    body.ticketId !== ""
  ) {
    if (
      typeof body.ticketId !== "string" ||
      !UUID_PATTERN.test(body.ticketId.trim())
    ) {
      return jsonError("ID tiket tidak valid.", 400);
    }
    ticketId = body.ticketId.trim();
  }

  let catatan: string | null = null;
  if ("catatan" in body && body.catatan !== undefined && body.catatan !== null) {
    if (typeof body.catatan !== "string") {
      return jsonError("Catatan stok tidak valid.", 400);
    }
    catatan = body.catatan.trim() || null;
  }

  const { data: rpcResult, error: rpcError } = await supabase.rpc(
    "adjust_inventory_stock",
    {
      p_kode: kode,
      p_delta: delta,
      p_jenis: jenis,
      p_ticket_id: ticketId,
      p_catatan: catatan,
      p_actor_id: user.id,
    },
  );

  if (rpcError) {
    return jsonError(pesanErrorAman(rpcError, "Permintaan tidak dapat diproses."), 400);
  }

  const result = rpcResult as {
    movement_id: string;
    kode: string;
    nama: string;
    satuan: string;
    stok_sebelum: number;
    stok_sesudah: number;
    stok_minimum: number;
  };

  await kirimAlarmStokMenipis(result).catch((err) =>
    console.error("Gagal mengirim alarm stok menipis:", err),
  );

  let waitingProcurementCount = 0;
  if (result.stok_sebelum <= 0 && result.stok_sesudah > 0) {
    const { count } = await supabase
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .eq("status", "menunggu_pengadaan")
      .eq("stock_kode", kode);

    waitingProcurementCount = count ?? 0;
  }

  revalidateTag("stocks", { expire: 0 });
  revalidatePath("/stok");
  revalidatePath("/antrian");
  revalidatePath("/dashboard");
  revalidatePath("/tiket/baru");
  revalidatePath("/lapor");
  if (ticketId) {
    revalidatePath(`/tiket/${ticketId}`);
  }

  return NextResponse.json(
    {
      ok: true,
      result,
      waitingProcurementCount,
    },
    { headers: NO_STORE_HEADERS },
  );
}
