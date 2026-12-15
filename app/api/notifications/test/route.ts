import { NextResponse } from "next/server";
import { checkSameOrigin } from "@/lib/csrf";
import { dispatchUserNotification } from "@/lib/in-app-notifications";
import { createClient } from "@/lib/supabase/server";

const NO_STORE = { "Cache-Control": "no-store" };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

export async function POST(request: Request) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return jsonError("Belum login.", 401);

  const result = await dispatchUserNotification({
    userId: user.id,
    jenis: "test_notification",
    judul: "Uji Notifikasi IT Service Desk",
    pesan:
      "Notifikasi in-app dan Web Push Anda terhubung dengan baik.",
    tautan: "/profil",
  });

  return NextResponse.json({ ok: true, result }, { headers: NO_STORE });
}
