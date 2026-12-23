import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getClientIp } from "@/lib/client-ip";
import { checkSameOrigin } from "@/lib/csrf";
import { hitungPrioritas, parseAturanKenaikan, type Prioritas } from "@/lib/prioritas";
import { laporanCocokInsiden } from "@/lib/insiden-massal";
import { gabungkanKeInsiden } from "@/lib/insiden-massal-server";
import { checkEndpointRateLimit } from "@/lib/rate-limit";
import { getInsidenMassal } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Pembuatan tiket oleh user login. Dulu form menulis langsung ke tabel lewat
// PostgREST, sehingga validasi, prioritas, dan batas pemakaian bisa dilewati.
// Sekarang hak INSERT langsung dicabut (migrasi 0040) dan semua lewat sini.

// Sengaja longgar: ID seed lama (mis. 1111...) bukan UUID v4.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TICKETS_PER_USER = 20;
const WINDOW_MINUTES = 15;

function jsonError(error: string, status: number, headers?: Record<string, string>) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store", ...headers } },
  );
}

function isPriority(value: unknown): value is Prioritas {
  return value === "P0" || value === "P1" || value === "P2" || value === "P3";
}

function optionalInt(value: unknown, max: number): number | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > max) return "invalid";
  return n;
}

export async function POST(request: Request) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return jsonError("Belum login.", 401);

  const limit = await checkEndpointRateLimit({
    ip: `user:${user.id}:${getClientIp(request)}`,
    bucket: "tiket-login",
    limit: TICKETS_PER_USER,
    windowMinutes: WINDOW_MINUTES,
  });
  if (!limit.success) {
    return jsonError(
      "Terlalu banyak tiket dalam waktu singkat. Coba lagi beberapa menit lagi.",
      429,
    );
  }

  let payload: Record<string, unknown>;
  try {
    const raw = (await request.json()) as unknown;
    if (typeof raw !== "object" || raw === null) throw new Error();
    payload = raw as Record<string, unknown>;
  } catch {
    return jsonError("Data tiket tidak valid.", 400);
  }

  const categoryId = typeof payload.categoryId === "string" ? payload.categoryId : "";
  const requestedSiteId = typeof payload.siteId === "string" ? payload.siteId : "";
  const deskripsi = typeof payload.deskripsi === "string" ? payload.deskripsi.trim() : "";
  const nomorAset = typeof payload.nomorAset === "string" ? payload.nomorAset.trim() : "";
  const penanganan = payload.penanganan;
  const rekomendasiUpgradeRam = payload.rekomendasiUpgradeRam === true;
  const jumlahUser = optionalInt(payload.jumlahUserTerdampak, 1_000_000);
  const jumlahTask = optionalInt(payload.jumlahTask, 100_000);

  if (!UUID_PATTERN.test(categoryId)) return jsonError("Kategori tidak valid.", 400);
  if (requestedSiteId && !UUID_PATTERN.test(requestedSiteId)) {
    return jsonError("Site tidak valid.", 400);
  }
  if (deskripsi.length < 5 || deskripsi.length > 5000) {
    return jsonError("Deskripsi harus 5 sampai 5.000 karakter.", 400);
  }
  if (nomorAset.length > 120) return jsonError("Nomor aset terlalu panjang.", 400);
  if (penanganan !== "remote" && penanganan !== "onsite") {
    return jsonError("Pilihan penanganan tidak valid.", 400);
  }
  if (jumlahUser === "invalid") return jsonError("Jumlah user terdampak tidak valid.", 400);
  if (jumlahTask === "invalid") return jsonError("Jumlah task tidak valid.", 400);

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (err) {
    console.error("Konfigurasi Supabase admin tidak tersedia:", err instanceof Error ? err.message : err);
    return jsonError("Gagal membuat tiket. Silakan coba lagi.", 500);
  }

  const { data: profile, error: profileError } = await admin
    .from("users")
    .select("peran, site_id")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile) {
    if (profileError) console.error("Gagal membaca profil pembuat tiket:", profileError.message);
    return jsonError("Profil akun tidak ditemukan.", 403);
  }
  const isStaff = profile.peran === "it" || profile.peran === "admin";

  // Site mengikuti profil. Hanya akun tanpa site yang boleh memilih site aktif.
  const siteId = profile.site_id ?? requestedSiteId;
  if (!siteId) return jsonError("Site belum dipilih.", 400);

  const [{ data: category, error: categoryError }, { data: site, error: siteError }] =
    await Promise.all([
      admin
        .from("categories")
        .select("id, nama, tipe, prioritas_default, prioritas_naik, butuh_aset, bisa_remote, aktif")
        .eq("id", categoryId)
        .maybeSingle(),
      admin.from("sites").select("id, jumlah_user, aktif").eq("id", siteId).maybeSingle(),
    ]);

  if (categoryError || siteError) {
    console.error("Gagal memeriksa kategori/site tiket:", categoryError?.message ?? siteError?.message);
    return jsonError("Gagal memeriksa data tiket.", 500);
  }
  if (!site || !site.aktif) return jsonError("Site tidak ditemukan atau tidak aktif.", 400);
  if (!category || !category.aktif || (category.tipe === "internal" && !isStaff)) {
    return jsonError("Kategori tidak ditemukan atau tidak aktif.", 400);
  }
  if (!isPriority(category.prioritas_default)) {
    console.error("Kategori memiliki prioritas default tidak valid:", categoryId);
    return jsonError("Konfigurasi kategori tidak valid.", 500);
  }
  if (category.butuh_aset && !nomorAset) {
    return jsonError("Kategori ini mewajibkan nomor aset.", 400);
  }
  if (penanganan === "remote" && !category.bisa_remote) {
    return jsonError("Kategori ini tidak mendukung penanganan remote.", 400);
  }

  const rule = parseAturanKenaikan(category.prioritas_naik);
  const needsAffectedUsers =
    rule?.tipe === "persen_site" ||
    rule?.tipe === "jumlah_user" ||
    category.nama.startsWith("Internet lambat") ||
    category.nama.startsWith("Masalah VPN");
  if (needsAffectedUsers && jumlahUser === null) {
    return jsonError("Isi berapa orang yang ikut terdampak (minimal 1).", 400);
  }
  if (rule?.tipe === "jumlah_task" && jumlahTask === null) {
    return jsonError("Masukkan jumlah task (minimal 1).", 400);
  }

  // Prioritas dihitung di server; pengguna tidak bisa mengaku lebih banyak
  // terdampak daripada jumlah user di site-nya.
  const jumlahUserDinilai =
    jumlahUser !== null && site.jumlah_user > 0 ? Math.min(jumlahUser, site.jumlah_user) : jumlahUser;
  const prioritas = hitungPrioritas({
    prioritasDefault: category.prioritas_default,
    aturan: rule,
    jumlahUserTerdampak: jumlahUserDinilai ?? undefined,
    jumlahUserSite: site.jumlah_user,
    jumlahTaskVendor: jumlahTask ?? undefined,
  });

  const { data: ticket, error: insertError } = await admin
    .from("tickets")
    .insert({
      pembuat_id: user.id,
      site_id: site.id,
      category_id: category.id,
      tipe: category.tipe,
      deskripsi,
      prioritas,
      jumlah_user_terdampak: jumlahUser,
      jumlah_task: rule?.tipe === "jumlah_task" ? jumlahTask : null,
      nomor_aset: nomorAset || null,
      penanganan,
      rekomendasi_upgrade_ram: rekomendasiUpgradeRam,
    })
    .select("id, status, stock_kode")
    .single();

  if (insertError || !ticket) {
    console.error("Gagal membuat tiket login:", insertError?.message ?? "Respons tiket kosong.");
    return jsonError("Gagal membuat tiket. Silakan coba lagi.", 500);
  }

  // Tiket bersparepart memesan stok; angka stok bebas di halaman lain ikut berubah.
  if (ticket.stock_kode) revalidateTag("stocks", { expire: 0 });

  // Bagian dari gangguan massal: gabung ke tiket induk yang sedang ditangani.
  const insiden = await getInsidenMassal();
  const digabungKe = laporanCocokInsiden(insiden, { categoryId: category.id, siteId: site.id })
    ? await gabungkanKeInsiden(admin, insiden, ticket.id)
    : null;

  return NextResponse.json(
    { id: ticket.id, status: ticket.status, digabungKe },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
