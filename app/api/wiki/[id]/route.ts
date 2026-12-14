import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { checkSameOrigin } from "@/lib/csrf";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

async function requireStaff() {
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
  return user;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const user = await requireStaff();
  if (!user) return jsonError("Hanya IT atau admin yang diizinkan.", 403);

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) return jsonError("ID artikel tidak valid.", 400);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonError("Data tidak valid.", 400);
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return jsonError("Data tidak valid.", 400);
  }

  const record = payload as Record<string, unknown>;
  const updates: Record<string, unknown> = {};

  if ("judul" in record && record.judul !== undefined) {
    if (typeof record.judul !== "string") {
      return jsonError("Judul artikel tidak valid.", 400);
    }
    const judulTrimmed = record.judul.trim();
    if (judulTrimmed.length < 3 || judulTrimmed.length > 200) {
      return jsonError("Judul artikel harus 3–200 karakter.", 400);
    }
    updates.judul = judulTrimmed;
  }
  if ("grup" in record && record.grup !== undefined) {
    if (typeof record.grup !== "string" || !record.grup.trim()) {
      return jsonError("Grup artikel tidak valid.", 400);
    }
    updates.grup = record.grup.trim().slice(0, 120);
  }
  if ("category_id" in record && record.category_id !== undefined) {
    if (record.category_id === null || record.category_id === "") {
      updates.category_id = null;
    } else if (
      typeof record.category_id === "string" &&
      UUID_PATTERN.test(record.category_id.trim())
    ) {
      updates.category_id = record.category_id.trim();
    } else {
      return jsonError("ID kategori tidak valid.", 400);
    }
  }
  if ("masalah" in record && record.masalah !== undefined) {
    if (typeof record.masalah !== "string") {
      return jsonError("Deskripsi masalah tidak valid.", 400);
    }
    const masalahTrimmed = record.masalah.trim();
    if (masalahTrimmed.length < 5 || masalahTrimmed.length > 5000) {
      return jsonError("Deskripsi masalah harus 5–5000 karakter.", 400);
    }
    updates.masalah = masalahTrimmed;
  }
  if ("solusi" in record && record.solusi !== undefined) {
    if (typeof record.solusi !== "string") {
      return jsonError("Langkah solusi tidak valid.", 400);
    }
    const solusiTrimmed = record.solusi.trim();
    if (solusiTrimmed.length < 5 || solusiTrimmed.length > 10000) {
      return jsonError("Langkah solusi harus 5–10000 karakter.", 400);
    }
    updates.solusi = solusiTrimmed;
  }
  if ("status" in record && record.status !== undefined) {
    if (record.status !== "draft" && record.status !== "published") {
      return jsonError("Status artikel tidak valid.", 400);
    }
    updates.status = record.status;
  }
  if ("is_internal" in record && record.is_internal !== undefined) {
    if (typeof record.is_internal !== "boolean") {
      return jsonError("Status internal artikel tidak valid.", 400);
    }
    updates.is_internal = record.is_internal;
  }
  if ("kata_kunci" in record && record.kata_kunci !== undefined) {
    if (Array.isArray(record.kata_kunci)) {
      updates.kata_kunci = record.kata_kunci
        .filter((k): k is string => typeof k === "string")
        .map((k) => k.trim())
        .filter(Boolean);
    } else if (typeof record.kata_kunci === "string") {
      updates.kata_kunci = record.kata_kunci
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
    } else {
      return jsonError("Kata kunci artikel tidak valid.", 400);
    }
  }

  if (Object.keys(updates).length === 0) {
    return jsonError("Minimal satu kolom perubahan wajib diisi.", 400);
  }
  updates.diperbarui_pada = new Date().toISOString();

  const admin = createAdminClient();
  const { data: updated, error } = await admin
    .from("knowledge_articles")
    .update(updates)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return jsonError("Gagal memperbarui artikel.", 500);
  if (!updated) return jsonError("Artikel tidak ditemukan.", 404);

  revalidateTag("wiki", { expire: 0 });

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const user = await requireStaff();
  if (!user) return jsonError("Hanya IT atau admin yang diizinkan.", 403);

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) return jsonError("ID artikel tidak valid.", 400);

  const admin = createAdminClient();
  const { data: deleted, error } = await admin
    .from("knowledge_articles")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return jsonError("Gagal menghapus artikel.", 500);
  if (!deleted) return jsonError("Artikel tidak ditemukan.", 404);

  revalidateTag("wiki", { expire: 0 });

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
