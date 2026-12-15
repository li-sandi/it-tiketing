import { NextResponse } from "next/server";
import { checkSameOrigin } from "@/lib/csrf";
import { createClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NO_STORE = { "Cache-Control": "no-store" };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return jsonError("Belum login.", 401);

  const [
    { data: items, error: listError },
    { count: unreadCount, error: countError },
  ] = await Promise.all([
    supabase
      .from("in_app_notifications")
      .select("id, ticket_id, jenis, judul, pesan, tautan, dibaca, dibaca_pada, dibuat_pada")
      .eq("user_id", user.id)
      .order("dibuat_pada", { ascending: false })
      .limit(20),
    supabase
      .from("in_app_notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("dibaca", false),
  ]);

  if (listError || countError) {
    return jsonError("Gagal memuat notifikasi.", 500);
  }

  return NextResponse.json(
    {
      notifications: items ?? [],
      unreadCount: unreadCount ?? 0,
    },
    { headers: NO_STORE },
  );
}

export async function PATCH(request: Request) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return jsonError("Belum login.", 401);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonError("Data permintaan tidak valid.", 400);
  }
  if (typeof payload !== "object" || payload === null) {
    return jsonError("Data permintaan tidak valid.", 400);
  }

  const r = payload as Record<string, unknown>;
  const now = new Date().toISOString();

  if (r.markAll === true) {
    const { error } = await supabase
      .from("in_app_notifications")
      .update({ dibaca: true, dibaca_pada: now })
      .eq("user_id", user.id)
      .eq("dibaca", false);

    if (error) return jsonError("Gagal menandai semua notifikasi.", 500);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  const id = typeof r.id === "string" ? r.id : "";
  if (!UUID_PATTERN.test(id)) {
    return jsonError("ID notifikasi tidak valid.", 400);
  }

  const { error } = await supabase
    .from("in_app_notifications")
    .update({ dibaca: true, dibaca_pada: now })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return jsonError("Gagal menandai notifikasi.", 500);

  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
