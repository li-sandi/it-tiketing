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

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return jsonError("Belum login.", 401);

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const grup = searchParams.get("grup")?.trim() ?? "";

  let query = supabase
    .from("knowledge_articles")
    .select(
      "id, judul, grup, category_id, masalah, solusi, kata_kunci, sumber_ticket_id, status, is_internal, dibuat_pada, diperbarui_pada",
    )
    .order("diperbarui_pada", { ascending: false })
    .limit(100);

  if (grup) query = query.eq("grup", grup);
  if (q) query = query.textSearch("search_vector", q, { type: "websearch" });

  const { data, error } = await query;
  if (error) return jsonError("Gagal memuat artikel wiki.", 500);
  return NextResponse.json(
    { articles: data ?? [] },
    { headers: { "Cache-Control": "no-store" } },
  );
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
    .select("peran")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.peran !== "it" && profile?.peran !== "admin") {
    return jsonError("Hanya IT atau admin yang dapat membuat artikel SOP.", 403);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonError("Data artikel tidak valid.", 400);
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return jsonError("Data artikel tidak valid.", 400);
  }

  const record = payload as Record<string, unknown>;
  const judul = typeof record.judul === "string" ? record.judul.trim() : "";
  const grup = typeof record.grup === "string" ? record.grup.trim() : "Lainnya";
  const masalah = typeof record.masalah === "string" ? record.masalah.trim() : "";
  const solusi = typeof record.solusi === "string" ? record.solusi.trim() : "";
  let status: "draft" | "published" = "draft";
  if ("status" in record && record.status !== undefined) {
    if (record.status !== "draft" && record.status !== "published") {
      return jsonError("Status artikel tidak valid.", 400);
    }
    status = record.status;
  }
  const isInternal = record.is_internal === true;

  let categoryId: string | null = null;
  if (
    "category_id" in record &&
    record.category_id !== undefined &&
    record.category_id !== null &&
    record.category_id !== ""
  ) {
    if (
      typeof record.category_id !== "string" ||
      !UUID_PATTERN.test(record.category_id.trim())
    ) {
      return jsonError("ID kategori tidak valid.", 400);
    }
    categoryId = record.category_id.trim();
  }

  let sumberTicketId: string | null = null;
  if (
    "sumber_ticket_id" in record &&
    record.sumber_ticket_id !== undefined &&
    record.sumber_ticket_id !== null &&
    record.sumber_ticket_id !== ""
  ) {
    if (
      typeof record.sumber_ticket_id !== "string" ||
      !UUID_PATTERN.test(record.sumber_ticket_id.trim())
    ) {
      return jsonError("ID tiket sumber tidak valid.", 400);
    }
    sumberTicketId = record.sumber_ticket_id.trim();
  }
  const kataKunci = Array.isArray(record.kata_kunci)
    ? record.kata_kunci
        .filter((k): k is string => typeof k === "string")
        .map((k) => k.trim())
        .filter(Boolean)
    : typeof record.kata_kunci === "string"
      ? record.kata_kunci
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean)
      : [];

  if (judul.length < 3 || judul.length > 200) {
    return jsonError("Judul artikel harus 3–200 karakter.", 400);
  }
  if (masalah.length < 5 || masalah.length > 5000) {
    return jsonError("Deskripsi masalah harus 5–5000 karakter.", 400);
  }
  if (solusi.length < 5 || solusi.length > 10000) {
    return jsonError("Langkah solusi harus 5–10000 karakter.", 400);
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("knowledge_articles")
    .insert({
      judul,
      grup: grup || "Lainnya",
      category_id: categoryId,
      masalah,
      solusi,
      kata_kunci: kataKunci,
      sumber_ticket_id: sumberTicketId,
      status,
      is_internal: isInternal,
      dibuat_oleh: user.id,
    })
    .select("*")
    .single();

  if (error) {
    console.error("Gagal menyimpan artikel wiki:", error.message);
    return jsonError("Gagal menyimpan artikel wiki.", 500);
  }

  revalidateTag("wiki", { expire: 0 });

  return NextResponse.json(
    { ok: true, article: data },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
