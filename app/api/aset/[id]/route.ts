import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { checkSameOrigin } from "@/lib/csrf";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { pesanErrorAman } from "@/lib/pesan-error";
import { logAdminAction } from "@/lib/admin-audit";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

async function getAssetOperator() {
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
  if (
    profile?.peran !== "it" &&
    profile?.peran !== "admin" &&
    profile?.peran !== "ga"
  ) {
    return null;
  }
  return user;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const user = await getAssetOperator();
  if (!user) return jsonError("Akses IT, Admin, atau GA diperlukan.", 403);

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) return jsonError("ID aset tidak valid.", 400);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonError("Data tidak valid.", 400);
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return jsonError("Data tidak valid.", 400);
  }

  const r = payload as Record<string, unknown>;
  const updates: Record<string, unknown> = {
    diperbarui_pada: new Date().toISOString(),
  };

  if ("nama_perangkat" in r) {
    if (typeof r.nama_perangkat !== "string" || !r.nama_perangkat.trim()) {
      return jsonError("Nama perangkat tidak valid.", 400);
    }
    updates.nama_perangkat = r.nama_perangkat.trim().slice(0, 120);
  }
  if ("tipe" in r) {
    if (
      typeof r.tipe !== "string" ||
      !["laptop", "pc", "hp", "printer", "jaringan", "lainnya"].includes(r.tipe)
    ) {
      return jsonError("Tipe aset tidak valid.", 400);
    }
    updates.tipe = r.tipe;
  }
  if ("ram_gb" in r) {
    if (r.ram_gb === null || r.ram_gb === "") {
      updates.ram_gb = null;
    } else {
      const parsedRam = Number(r.ram_gb);
      if (!Number.isSafeInteger(parsedRam) || parsedRam < 1 || parsedRam > 1024) {
        return jsonError("Kapasitas RAM harus berupa bilangan bulat 1 sampai 1024 GB.", 400);
      }
      updates.ram_gb = parsedRam;
    }
  }
  if ("site_id" in r) {
    if (r.site_id === null || r.site_id === "") {
      updates.site_id = null;
    } else if (typeof r.site_id === "string" && UUID_PATTERN.test(r.site_id)) {
      updates.site_id = r.site_id;
    } else {
      return jsonError("ID site tidak valid.", 400);
    }
  }
  if ("pemegang_nama" in r) {
    updates.pemegang_nama =
      typeof r.pemegang_nama === "string" && r.pemegang_nama.trim()
        ? r.pemegang_nama.trim().slice(0, 120)
        : null;
  }
  if ("anydesk_id" in r) {
    updates.anydesk_id =
      typeof r.anydesk_id === "string" && r.anydesk_id.trim()
        ? r.anydesk_id.trim().slice(0, 120)
        : null;
  }
  if ("uv_id" in r) {
    updates.uv_id =
      typeof r.uv_id === "string" && r.uv_id.trim()
        ? r.uv_id.trim().slice(0, 120)
        : null;
  }
  if ("status" in r) {
    if (
      typeof r.status !== "string" ||
      !["aktif", "perbaikan", "nonaktif"].includes(r.status)
    ) {
      return jsonError("Status aset tidak valid.", 400);
    }
    updates.status = r.status;
  }

  const admin = createAdminClient();
  const { error } = await admin.from("assets").update(updates).eq("id", id);
  if (error) return jsonError(pesanErrorAman(error, "Gagal memperbarui aset."), 400);

  revalidateTag("assets", { expire: 0 });

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const user = await getAssetOperator();
  if (!user) return jsonError("Akses IT, Admin, atau GA diperlukan.", 403);

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) return jsonError("ID aset tidak valid.", 400);

  const admin = createAdminClient();
  const { data: removed, error } = await admin
    .from("assets")
    .delete()
    .eq("id", id)
    .select("nomor_aset, nama_perangkat")
    .maybeSingle();
  if (error) return jsonError("Gagal menghapus aset.", 500);
  if (removed) {
    await logAdminAction({
      aktorId: user.id,
      aksi: "delete",
      entitas: "aset",
      entitasId: id,
      ringkasan: `Hapus aset ${removed.nomor_aset} (${removed.nama_perangkat})`,
      detail: removed,
    });
  }

  revalidateTag("assets", { expire: 0 });

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
