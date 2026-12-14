import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const NO_STORE = { "Cache-Control": "no-store" };

function sanitizeIlike(raw: string) {
  return raw.replace(/[,%*()\\"_]/g, "").trim().slice(0, 80);
}

export async function GET(request: Request) {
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

  const { searchParams } = new URL(request.url);
  const q = sanitizeIlike(searchParams.get("q") ?? "");
  if (q.length < 2) {
    return NextResponse.json(
      { tickets: [], assets: [], wiki: [] },
      { headers: NO_STORE },
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from("users")
    .select("peran")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return NextResponse.json(
      { error: "Gagal memuat profil pengguna." },
      { status: 500, headers: NO_STORE },
    );
  }

  const role = profile?.peran ?? "user";
  const isStaff = role === "it" || role === "admin";
  const canReadAssets = isStaff || role === "ga";
  const pattern = `%${q}%`;

  let ticketQuery = supabase
    .from("tickets")
    .select("id, nomor_tiket, status, prioritas, deskripsi")
    .or(`nomor_tiket.ilike.${pattern},deskripsi.ilike.${pattern}`)
    .order("dibuat_pada", { ascending: false })
    .limit(5);

  if (role === "user") {
    ticketQuery = ticketQuery.eq("pembuat_id", user.id);
  } else if (role === "ga") {
    ticketQuery = ticketQuery.or(
      `pembuat_id.eq.${user.id},approval_status.neq.tidak_perlu`,
    );
  }

  let wikiQuery = supabase
    .from("knowledge_articles")
    .select("id, judul, grup")
    .or(`judul.ilike.${pattern},masalah.ilike.${pattern}`)
    .order("diperbarui_pada", { ascending: false })
    .limit(5);

  if (!isStaff) {
    wikiQuery = wikiQuery.eq("status", "published").eq("is_internal", false);
  }

  const assetPromise = canReadAssets
    ? supabase
        .from("assets")
        .select("id, nomor_aset, nama_perangkat, pemegang_nama")
        .or(
          `nomor_aset.ilike.${pattern},nama_perangkat.ilike.${pattern},pemegang_nama.ilike.${pattern}`,
        )
        .order("nomor_aset")
        .limit(5)
    : Promise.resolve({ data: [], error: null });

  const [
    { data: tickets, error: ticketsError },
    { data: assets, error: assetsError },
    { data: wiki, error: wikiError },
  ] = await Promise.all([ticketQuery, assetPromise, wikiQuery]);

  if (ticketsError || assetsError || wikiError) {
    return NextResponse.json(
      { error: "Gagal melakukan pencarian." },
      { status: 500, headers: NO_STORE },
    );
  }

  return NextResponse.json(
    {
      tickets: tickets ?? [],
      assets: assets ?? [],
      wiki: wiki ?? [],
    },
    { headers: NO_STORE },
  );
}
