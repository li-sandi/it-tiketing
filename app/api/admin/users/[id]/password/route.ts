import { NextResponse } from "next/server";
import { logAdminAction } from "@/lib/admin-audit";
import { getAdminUser } from "@/lib/admin-auth";
import { checkSameOrigin } from "@/lib/csrf";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIN_PASSWORD_LENGTH = 8;
// bcrypt (dipakai Supabase Auth) hanya membaca 72 byte pertama.
const MAX_PASSWORD_BYTES = 72;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

// Admin mengganti kata sandi login user lain (atau miliknya sendiri) tanpa
// lewat dashboard Supabase. Kata sandi tidak pernah dicatat di log.
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/admin/users/[id]/password">,
) {
  const adminUser = await getAdminUser();
  if (!adminUser) return jsonError("Akses admin diperlukan.", 403);

  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) return jsonError("ID user tidak valid.", 400);

  let password: unknown;
  try {
    ({ password } = (await request.json()) as { password?: unknown });
  } catch {
    return jsonError("Data tidak valid.", 400);
  }
  if (typeof password !== "string" || password.trim().length < MIN_PASSWORD_LENGTH) {
    return jsonError(`Kata sandi minimal ${MIN_PASSWORD_LENGTH} karakter.`, 400);
  }
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    return jsonError("Kata sandi terlalu panjang (maksimal 72 karakter).", 400);
  }

  const admin = createAdminClient();
  const { data: target, error: targetError } = await admin
    .from("users")
    .select("id, nama")
    .eq("id", id)
    .maybeSingle();
  if (targetError) {
    console.error("Gagal memeriksa user target:", targetError.message);
    return jsonError("Gagal memeriksa user.", 500);
  }
  if (!target) return jsonError("User tidak ditemukan.", 404);

  const { error } = await admin.auth.admin.updateUserById(id, { password });
  if (error) {
    console.error("Gagal mengganti kata sandi user:", error.message);
    const weak = /password/i.test(error.message);
    return jsonError(
      weak
        ? "Kata sandi ditolak sistem login. Pakai kombinasi yang lebih kuat."
        : "Gagal mengganti kata sandi.",
      weak ? 400 : 500,
    );
  }

  await logAdminAction({
    aktorId: adminUser.user.id,
    aksi: "update",
    entitas: "user",
    entitasId: id,
    ringkasan: `Mengganti kata sandi user ${target.nama}`,
  });

  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
