import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { encryptSecret } from "@/lib/crypto";
import { checkSameOrigin } from "@/lib/csrf";
import {
  dispatchUserNotification,
  dispatchUsersNotification,
} from "@/lib/in-app-notifications";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { escapeIlikePattern } from "@/lib/ilike";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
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

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonError("Data kredensial tidak valid.", 400);
  }
  if (typeof payload !== "object" || payload === null) {
    return jsonError("Data kredensial tidak valid.", 400);
  }

  const record = payload as Record<string, unknown>;
  const ticketId = typeof record.ticketId === "string" ? record.ticketId : "";
  const anydeskId = typeof record.anydeskId === "string" ? record.anydeskId.trim() : "";
  const anydeskPassword =
    typeof record.anydeskPassword === "string" ? record.anydeskPassword.trim() : "";
  const uvId = typeof record.uvId === "string" ? record.uvId.trim() : "";
  const uvPassword =
    typeof record.uvPassword === "string" ? record.uvPassword.trim() : "";

  if (!UUID_PATTERN.test(ticketId)) {
    return jsonError("ID tiket tidak valid.", 400);
  }
  if (
    anydeskId.length > 120 ||
    uvId.length > 120 ||
    anydeskPassword.length > 200 ||
    uvPassword.length > 200
  ) {
    return jsonError("Kredensial remote terlalu panjang.", 400);
  }

  const { data: ticket, error: ticketError } = await supabase
    .from("tickets")
    .select("id, nomor_tiket, nomor_aset, status, it_id")
    .eq("id", ticketId)
    .eq("pembuat_id", user.id)
    .maybeSingle();
  if (ticketError) return jsonError("Gagal memverifikasi tiket.", 500);
  if (!ticket) return jsonError("Tiket tidak ditemukan.", 404);
  if (ticket.status === "selesai" || ticket.status === "ditutup") {
    return jsonError(
      "Tiket sudah selesai atau ditutup dan kredensial remote tidak dapat diperbarui.",
      400,
    );
  }

  let resolvedAnydeskId = anydeskId;
  let resolvedUvId = uvId;
  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return jsonError("Konfigurasi server tidak tersedia.", 500);
  }
  if (ticket.nomor_aset && (!resolvedAnydeskId || !resolvedUvId)) {
    const escapedAssetNo = escapeIlikePattern(ticket.nomor_aset);
    const { data: registeredAsset } = await admin
      .from("assets")
      .select("anydesk_id, uv_id")
      .ilike("nomor_aset", escapedAssetNo)
      .maybeSingle();
    if (!resolvedAnydeskId && registeredAsset?.anydesk_id) {
      resolvedAnydeskId = registeredAsset.anydesk_id;
    }
    if (!resolvedUvId && registeredAsset?.uv_id) {
      resolvedUvId = registeredAsset.uv_id;
    }
  }

  let encAnydesk: string | null = null;
  let encUv: string | null = null;
  try {
    if (anydeskPassword) encAnydesk = encryptSecret(anydeskPassword);
    if (uvPassword) encUv = encryptSecret(uvPassword);
  } catch (err) {
    console.error("Gagal enkripsi kredensial remote:", err);
    return jsonError("Konfigurasi enkripsi kredensial belum tersedia.", 500);
  }

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const rows = [
    ...(resolvedAnydeskId || encAnydesk
      ? [
          {
            ticket_id: ticketId,
            aplikasi: "anydesk",
            remote_id: resolvedAnydeskId || "-",
            password_terenkripsi: encAnydesk,
            kedaluwarsa_pada: encAnydesk ? expiresAt : null,
          },
        ]
      : []),
    ...(resolvedUvId || encUv
      ? [
          {
            ticket_id: ticketId,
            aplikasi: "uv",
            remote_id: resolvedUvId || "-",
            password_terenkripsi: encUv,
            kedaluwarsa_pada: encUv ? expiresAt : null,
          },
        ]
      : []),
  ];

  if (!rows.length) {
    return jsonError(
      "Minimal satu ID atau password remote wajib diisi.",
      400,
    );
  }

  const { error: insertError } = await admin.from("remote_credentials").insert(rows);
  if (insertError) {
    console.error("Gagal menyimpan kredensial remote:", insertError.message);
    return jsonError("Gagal menyimpan kredensial remote.", 500);
  }

  let resumedToDiproses = false;
  if (ticket.status === "menunggu_user" && (encAnydesk || encUv)) {
    const { data: updated } = await admin
      .from("tickets")
      .update({ status: "diproses" })
      .eq("id", ticketId)
      .eq("status", "menunggu_user")
      .select("id")
      .maybeSingle();

    if (updated) {
      resumedToDiproses = true;
      await admin.from("ticket_comments").insert({
        ticket_id: ticketId,
        aktor_id: user.id,
        penulis_nama: user.email ?? "Pelapor",
        penulis_peran: "user",
        is_internal: false,
        isi: "Kredensial remote (AnyDesk/UltraViewer) telah diperbarui oleh pelapor.",
      });
      await admin.from("ticket_events").insert([
        {
          ticket_id: ticketId,
          aktor_id: user.id,
          jenis: "komentar",
          dari: "publik",
          ke: "Kredensial remote diperbarui",
        },
        {
          ticket_id: ticketId,
          aktor_id: user.id,
          jenis: "status",
          dari: "menunggu_user",
          ke: "diproses",
        },
      ]);

      if (ticket.it_id) {
        const { data: assignee } = await admin
          .from("users")
          .select("id, telegram_id")
          .eq("id", ticket.it_id)
          .maybeSingle();
        if (assignee) {
          await dispatchUserNotification({
            userId: assignee.id,
            ticketId,
            jenis: "ticket_resumed",
            judul: `Password remote diperbarui (${ticket.nomor_tiket})`,
            pesan: `Pelapor memperbarui akses remote dan status tiket ${ticket.nomor_tiket} kembali menjadi Diproses.`,
            tautan: `/tiket/${ticketId}`,
            telegramId: assignee.telegram_id,
          });
        }
      } else {
        const { data: itUsers } = await admin
          .from("users")
          .select("id, telegram_id")
          .eq("peran", "it");
        if (itUsers && itUsers.length > 0) {
          await dispatchUsersNotification(
            itUsers.map((itUser) => ({
              userId: itUser.id,
              ticketId,
              jenis: "ticket_resumed",
              judul: `Password remote diperbarui (${ticket.nomor_tiket})`,
              pesan: `Pelapor memperbarui akses remote dan status tiket ${ticket.nomor_tiket} kembali menjadi Diproses.`,
              tautan: `/tiket/${ticketId}`,
              telegramId: itUser.telegram_id,
            })),
          );
        }
      }

      revalidatePath(`/tiket/${ticketId}`);
      revalidatePath("/antrian");
      revalidatePath("/tiket");
      revalidatePath("/dashboard");
    }
  }

  return NextResponse.json(
    { ok: true, resumedToDiproses },
    { headers: { "Cache-Control": "no-store" } },
  );
}
