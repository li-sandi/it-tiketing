import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { logAdminAction } from "@/lib/admin-audit";
import { checkSameOrigin } from "@/lib/csrf";
import {
  INSIDEN_NONAKTIF,
  JUDUL_INSIDEN_MAKS,
  KUNCI_INSIDEN_MASSAL,
  type InsidenMassal,
} from "@/lib/insiden-massal";
import { getInsidenMassal } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { "Cache-Control": "no-store" };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

/** Hanya IT/admin yang boleh menyalakan atau mematikan mode gangguan massal. */
async function getStaf() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("users")
    .select("peran")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.peran !== "it" && profile?.peran !== "admin") return null;
  return { id: user.id };
}

async function simpan(nilai: InsidenMassal | { aktif: false }) {
  const admin = createAdminClient();
  const { error } = await admin.from("settings").upsert(
    {
      kunci: KUNCI_INSIDEN_MASSAL,
      nilai,
      diperbarui_pada: new Date().toISOString(),
    },
    { onConflict: "kunci" },
  );
  if (error) throw new Error(error.message);
  revalidateTag("settings", { expire: 0 });
  revalidatePath("/lapor");
  revalidatePath("/tiket/baru");
}

export async function POST(request: Request) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const staf = await getStaf();
  if (!staf) return jsonError("Hanya IT atau admin yang dapat mengubah mode gangguan massal.", 403);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonError("Data tidak valid.", 400);
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return jsonError("Data tidak valid.", 400);
  }
  const body = payload as Record<string, unknown>;
  const indukId = typeof body.indukId === "string" ? body.indukId.trim() : "";
  const judul = typeof body.judul === "string" ? body.judul.trim() : "";
  const semuaSite = body.semuaSite === true;

  if (!UUID_PATTERN.test(indukId)) return jsonError("ID tiket induk tidak valid.", 400);
  if (judul.length < 5 || judul.length > JUDUL_INSIDEN_MAKS) {
    return jsonError(`Judul gangguan 5 sampai ${JUDUL_INSIDEN_MAKS} karakter.`, 400);
  }

  const admin = createAdminClient();
  const { data: induk, error } = await admin
    .from("tickets")
    .select("id, nomor_tiket, category_id, site_id, status, digabung_ke_id")
    .eq("id", indukId)
    .maybeSingle();
  if (error) return jsonError("Gagal membaca tiket induk.", 500);
  if (!induk) return jsonError("Tiket induk tidak ditemukan.", 404);
  if (induk.digabung_ke_id) return jsonError("Tiket ini sudah digabung ke tiket lain.", 400);
  if (induk.status === "selesai" || induk.status === "ditutup") {
    return jsonError("Tiket induk sudah selesai atau ditutup.", 400);
  }

  const nilai: InsidenMassal = {
    aktif: true,
    induk_id: induk.id,
    nomor_induk: induk.nomor_tiket,
    judul,
    category_id: induk.category_id,
    site_id: semuaSite ? null : induk.site_id,
    diaktifkan_oleh: staf.id,
    dimulai_pada: new Date().toISOString(),
  };

  try {
    await simpan(nilai);
  } catch (err) {
    console.error("Gagal menyimpan mode gangguan massal:", err);
    return jsonError("Gagal menyalakan mode gangguan massal.", 500);
  }

  await logAdminAction({
    aktorId: staf.id,
    aksi: "update",
    entitas: "settings",
    entitasId: KUNCI_INSIDEN_MASSAL,
    ringkasan: `Menyalakan mode gangguan massal dengan tiket induk ${induk.nomor_tiket}`,
    detail: nilai,
  });

  return NextResponse.json({ ok: true, insiden: nilai }, { headers: NO_STORE });
}

export async function DELETE(request: Request) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const staf = await getStaf();
  if (!staf) return jsonError("Hanya IT atau admin yang dapat mengubah mode gangguan massal.", 403);

  const sebelumnya = await getInsidenMassal();
  try {
    await simpan({ aktif: false });
  } catch (err) {
    console.error("Gagal mematikan mode gangguan massal:", err);
    return jsonError("Gagal mematikan mode gangguan massal.", 500);
  }

  await logAdminAction({
    aktorId: staf.id,
    aksi: "update",
    entitas: "settings",
    entitasId: KUNCI_INSIDEN_MASSAL,
    ringkasan: `Mengakhiri mode gangguan massal${sebelumnya.nomor_induk ? ` (tiket induk ${sebelumnya.nomor_induk})` : ""}`,
    detail: INSIDEN_NONAKTIF,
  });

  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
