import { NextResponse } from "next/server";
import { getAssetsList } from "@/lib/data/assets";
import { escapeCsvCell } from "@/lib/laporan-metrics";
import { createClient } from "@/lib/supabase/server";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { error: "Belum login." },
      { status: 401, headers: NO_STORE },
    );
  }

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
    return NextResponse.json(
      { error: "Akses IT, Admin, atau GA diperlukan." },
      { status: 403, headers: NO_STORE },
    );
  }

  let assets: Awaited<ReturnType<typeof getAssetsList>> = [];
  try {
    assets = await getAssetsList();
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Gagal mengekspor data aset.",
      },
      { status: 500, headers: NO_STORE },
    );
  }

  const header = [
    "nomor_aset",
    "nama_perangkat",
    "tipe",
    "ram_gb",
    "site",
    "pemegang_nama",
    "anydesk_id",
    "uv_id",
    "status",
  ].join(",");

  const rows = assets.map((asset) => {
    const siteName = Array.isArray(asset.sites)
      ? asset.sites[0]?.nama ?? ""
      : asset.sites?.nama ?? "";
    return [
      asset.nomor_aset,
      asset.nama_perangkat,
      asset.tipe,
      asset.ram_gb ?? "",
      siteName,
      asset.pemegang_nama ?? "",
      asset.anydesk_id ?? "",
      asset.uv_id ?? "",
      asset.status,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  const csv = [header, ...rows].join("\n");
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="inventaris-aset.csv"',
      "Cache-Control": "no-store",
    },
  });
}
