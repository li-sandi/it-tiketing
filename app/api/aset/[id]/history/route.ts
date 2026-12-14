import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { "Cache-Control": "no-store" };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

function escapeIlikePattern(raw: string) {
  return raw.replace(/[\\%_]/g, "\\$&");
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return jsonError("Belum login.", 401);

  const { data: profile } = await supabase
    .from("users")
    .select("peran")
    .eq("id", user.id)
    .maybeSingle();

  if (
    profile?.peran !== "it" &&
    profile?.peran !== "admin" &&
    profile?.peran !== "ga"
  ) {
    return jsonError("Akses IT, Admin, atau GA diperlukan.", 403);
  }

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) return jsonError("ID aset tidak valid.", 400);

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return jsonError("Konfigurasi server tidak tersedia.", 500);
  }

  const { data: asset, error: assetError } = await admin
    .from("assets")
    .select("id, nomor_aset, nama_perangkat, tipe, ram_gb, pemegang_nama, status")
    .eq("id", id)
    .maybeSingle();

  if (assetError) return jsonError("Gagal memuat data aset.", 500);
  if (!asset) return jsonError("Aset tidak ditemukan.", 404);

  const [
    { data: byAssetId, error: byAssetIdError },
    { data: byAssetNumber, error: byAssetNumberError },
  ] = await Promise.all([
    admin
      .from("tickets")
      .select(
        "id, nomor_tiket, deskripsi, prioritas, status, dibuat_pada, selesai_pada, catatan_solusi, categories(nama)",
      )
      .eq("asset_id", asset.id)
      .order("dibuat_pada", { ascending: false })
      .limit(50),
    admin
      .from("tickets")
      .select(
        "id, nomor_tiket, deskripsi, prioritas, status, dibuat_pada, selesai_pada, catatan_solusi, categories(nama)",
      )
      .ilike("nomor_aset", escapeIlikePattern(asset.nomor_aset))
      .order("dibuat_pada", { ascending: false })
      .limit(50),
  ]);

  if (byAssetIdError || byAssetNumberError) {
    return jsonError("Gagal memuat riwayat servis aset.", 500);
  }

  const mergedMap = new Map<
    string,
    NonNullable<typeof byAssetId>[number]
  >();
  for (const row of [...(byAssetId ?? []), ...(byAssetNumber ?? [])]) {
    if (!mergedMap.has(row.id)) {
      mergedMap.set(row.id, row);
    }
  }

  const history = Array.from(mergedMap.values())
    .sort(
      (a, b) =>
        new Date(b.dibuat_pada).getTime() - new Date(a.dibuat_pada).getTime(),
    )
    .map((t) => ({
      id: t.id,
      nomor_tiket: t.nomor_tiket,
      deskripsi: t.deskripsi,
      prioritas: t.prioritas,
      status: t.status,
      dibuat_pada: t.dibuat_pada,
      selesai_pada: t.selesai_pada,
      catatan_solusi: t.catatan_solusi,
      kategori: Array.isArray(t.categories)
        ? t.categories[0]?.nama ?? "-"
        : (t.categories as { nama?: string } | null)?.nama ?? "-",
    }));

  return NextResponse.json(
    {
      asset,
      totalTickets: history.length,
      history,
    },
    { headers: NO_STORE },
  );
}
