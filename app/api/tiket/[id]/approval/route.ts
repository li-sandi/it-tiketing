import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkSameOrigin } from "@/lib/csrf";
import { dispatchUserNotification } from "@/lib/in-app-notifications";
import { notifApprovalKeputusan } from "@/lib/notifikasi";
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

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const { id: ticketId } = await params;
  if (!UUID_PATTERN.test(ticketId)) {
    return jsonError("ID tiket tidak valid.", 400);
  }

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
  if (profile?.peran !== "ga" && profile?.peran !== "admin") {
    return jsonError("Hanya GA atau admin yang dapat memutuskan approval.", 403);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonError("Data approval tidak valid.", 400);
  }
  if (typeof payload !== "object" || payload === null) {
    return jsonError("Data approval tidak valid.", 400);
  }

  const record = payload as Record<string, unknown>;
  const keputusan = record.keputusan;
  const catatan =
    typeof record.catatan === "string" ? record.catatan.trim().slice(0, 1000) : "";

  if (keputusan !== "disetujui" && keputusan !== "ditolak") {
    return jsonError("Keputusan harus disetujui atau ditolak.", 400);
  }

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return jsonError("Konfigurasi server tidak tersedia.", 500);
  }

  const { data: ticket, error: ticketError } = await admin
    .from("tickets")
    .select("id, nomor_tiket, approval_status, status, it_id, barang_nama")
    .eq("id", ticketId)
    .maybeSingle();
  if (ticketError || !ticket) {
    return jsonError("Tiket tidak ditemukan.", 404);
  }
  if (ticket.approval_status !== "menunggu") {
    return jsonError("Tiket ini tidak sedang menunggu persetujuan.", 409);
  }

  // Ditolak = barangnya tidak jadi, bukan masalahnya selesai. Tiket kembali ke
  // IT untuk dicarikan solusi lain; reservasi stok dilepas oleh trigger.
  const statusBaru =
    keputusan === "ditolak" && ticket.status === "menunggu_pengadaan"
      ? ticket.it_id
        ? "diproses"
        : "baru"
      : ticket.status;

  const { data: updatedApproval, error: updateError } = await admin
    .from("tickets")
    .update({
      approval_status: keputusan,
      approval_oleh: user.id,
      approval_pada: new Date().toISOString(),
      approval_catatan: catatan || null,
      ...(keputusan === "ditolak"
        ? { status: statusBaru, stock_kode: null, estimasi_pengadaan: null }
        : {}),
    })
    .eq("id", ticketId)
    .eq("approval_status", "menunggu")
    .eq("status", ticket.status)
    .select("id")
    .maybeSingle();

  if (updateError) {
    return jsonError("Gagal menyimpan keputusan approval.", 500);
  }
  if (!updatedApproval) {
    return jsonError("Tiket ini sudah diputuskan atau baru saja berubah. Muat ulang halaman.", 409);
  }

  await admin.from("ticket_events").insert({
    ticket_id: ticketId,
    aktor_id: user.id,
    jenis: "approval",
    dari: "menunggu",
    ke: keputusan,
  });

  const barang = ticket.barang_nama ?? "barang";
  if (keputusan === "ditolak") {
    revalidateTag("stocks", { expire: 0 });
    if (statusBaru !== ticket.status) {
      await admin.from("ticket_events").insert({
        ticket_id: ticketId,
        aktor_id: user.id,
        jenis: "status",
        dari: ticket.status,
        ke: statusBaru,
      });
    }
    await admin.from("ticket_comments").insert({
      ticket_id: ticketId,
      aktor_id: user.id,
      penulis_nama: "GA/Admin",
      penulis_peran: profile.peran,
      is_internal: false,
      isi: `Permintaan ${barang} tidak disetujui${catatan ? ` (catatan: ${catatan})` : ""}. Tim IT akan mencarikan solusi lain.`,
    });
  }

  // Telegram dikirim notifApprovalKeputusan; ini untuk lonceng di aplikasi.
  if (ticket.it_id) {
    await dispatchUserNotification({
      userId: ticket.it_id,
      ticketId,
      jenis: "approval_decided",
      judul: `${ticket.nomor_tiket}: ${barang} ${keputusan} GA`,
      pesan:
        catatan ||
        (keputusan === "ditolak"
          ? "Tiket kembali ke Anda untuk dicarikan solusi lain."
          : "Permintaan barang disetujui."),
      tautan: `/tiket/${ticketId}`,
    }).catch((err) => console.error("Gagal notif keputusan ke IT:", err));
  }

  await notifApprovalKeputusan(ticketId, keputusan, catatan).catch((err) =>
    console.error("Gagal notif keputusan approval:", err),
  );

  revalidatePath(`/tiket/${ticketId}`);
  revalidatePath("/dashboard");
  revalidatePath("/antrian");
  revalidatePath("/stok");

  return NextResponse.json(
    { ok: true, approvalStatus: keputusan },
    { headers: { "Cache-Control": "no-store" } },
  );
}
