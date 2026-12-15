"use server";

import { revalidatePath } from "next/cache";
import { requireAuthUser, type StrictAuthResult } from "@/lib/auth";
import { dispatchUserNotification } from "@/lib/in-app-notifications";
import {
  getNextTicketStatuses,
  type TicketStatus,
} from "@/lib/tiket-status";
import { notifTiketSelesai } from "@/lib/notifikasi";
import { purgeRemoteScreenshots } from "@/lib/remote-cleanup";
import { createAdminClient } from "@/lib/supabase/admin";
import { pesanErrorAman } from "@/lib/pesan-error";

type ActionResult = {
  error?: string;
  notice?: string;
};

type ActionContext =
  | {
      supabase: StrictAuthResult["supabase"];
      userId: string;
      role: "it" | "admin";
    }
  | { error: string };

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function getActionContext(): Promise<ActionContext> {
  const auth = await requireAuthUser();
  if (!auth) return { error: "Sesi tidak valid. Silakan login lagi." };
  const { supabase, user } = auth;

  const { data: profile, error: profileError } = await supabase
    .from("users")
    .select("peran")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return { error: pesanErrorAman(profileError, "Gagal memeriksa peran akun.") };
  }
  if (profile?.peran !== "it" && profile?.peran !== "admin") {
    return { error: "Aksi ini hanya tersedia untuk IT atau admin." };
  }

  return { supabase, userId: user.id, role: profile.peran };
}

function isActionError(context: ActionContext): context is { error: string } {
  return "error" in context;
}

async function writeEvents(
  context: Extract<ActionContext, { supabase: unknown }>,
  events: Array<{
    ticket_id: string;
    aktor_id: string;
    jenis: "status" | "assign" | "komentar";
    dari: string | null;
    ke: string;
  }>,
): Promise<string | null> {
  const { error } = await context.supabase.from("ticket_events").insert(events);
  return error?.message ?? null;
}

export async function claimTicket(ticketId: string): Promise<ActionResult> {
  if (!uuidPattern.test(ticketId)) return { error: "ID tiket tidak valid." };

  const context = await getActionContext();
  if (isActionError(context)) return context;

  const { data: ticket, error: readError } = await context.supabase
    .from("tickets")
    .select("id, it_id, status")
    .eq("id", ticketId)
    .maybeSingle();

  if (readError) return { error: pesanErrorAman(readError, "Gagal membaca tiket.") };
  if (!ticket) return { error: "Tiket tidak ditemukan." };
  if (
    !(ticket.status === "baru" || ticket.status === "menunggu_pengadaan") ||
    ticket.it_id
  ) {
    return { error: "Tiket ini sudah diproses atau sudah diambil IT lain." };
  }

  const now = new Date().toISOString();
  const { data: updated, error: updateError } = await context.supabase
    .from("tickets")
    .update({
      it_id: context.userId,
      status: "diproses",
      diproses_pada: now,
    })
    .eq("id", ticketId)
    .in("status", ["baru", "menunggu_pengadaan"])
    .is("it_id", null)
    .select("id")
    .maybeSingle();

  if (updateError) {
    return { error: pesanErrorAman(updateError, "Gagal mengambil tiket.") };
  }
  if (!updated) {
    return { error: "Tiket baru saja diambil orang lain. Muat ulang halaman." };
  }

  const eventError = await writeEvents(context, [
    {
      ticket_id: ticketId,
      aktor_id: context.userId,
      jenis: "assign",
      dari: null,
      ke: context.userId,
    },
    {
      ticket_id: ticketId,
      aktor_id: context.userId,
      jenis: "status",
      dari: ticket.status,
      ke: "diproses",
    },
  ]);

  revalidatePath("/tiket");
  revalidatePath("/antrian");
  revalidatePath("/dashboard");
  revalidatePath("/laporan");
  revalidatePath(`/tiket/${ticketId}`);

  if (eventError) {
    return {
      notice: `Tiket berhasil diambil, tetapi gagal menulis timeline: ${eventError}`,
    };
  }
  return { notice: "Tiket berhasil diambil." };
}

export async function changeTicketStatus(
  ticketId: string,
  nextStatus: TicketStatus,
  completion?: { poinKesulitan: number; catatanSolusi: string },
  options?: { reason?: string },
): Promise<ActionResult> {
  if (!uuidPattern.test(ticketId)) return { error: "ID tiket tidak valid." };
  if (
    !Object.prototype.hasOwnProperty.call(
      {
        baru: true,
        diproses: true,
        menunggu_user: true,
        dijadwalkan_kunjungan: true,
        menunggu_pengadaan: true,
        selesai: true,
        ditutup: true,
      },
      nextStatus,
    )
  ) {
    return { error: "Status tiket tidak valid." };
  }

  const context = await getActionContext();
  if (isActionError(context)) return context;

  const { data: ticket, error: readError } = await context.supabase
    .from("tickets")
    .select("id, nomor_tiket, pembuat_id, it_id, status, diproses_pada")
    .eq("id", ticketId)
    .maybeSingle();

  if (readError) return { error: pesanErrorAman(readError, "Gagal membaca tiket.") };
  if (!ticket) return { error: "Tiket tidak ditemukan." };

  const currentStatus = ticket.status as TicketStatus;
  if (!getNextTicketStatuses(currentStatus).includes(nextStatus)) {
    return {
      error: `Perubahan status dari ${currentStatus} ke ${nextStatus} tidak diizinkan.`,
    };
  }
  if (nextStatus === "selesai") {
    if (!completion) {
      return {
        error: "Poin kesulitan dan catatan solusi wajib diisi untuk menyelesaikan tiket.",
      };
    }
    if (typeof completion.catatanSolusi !== "string") {
      return { error: "Catatan solusi harus berupa teks yang valid." };
    }
    if (
      !Number.isInteger(completion.poinKesulitan) ||
      completion.poinKesulitan < 1 ||
      completion.poinKesulitan > 5
    ) {
      return { error: "Poin kesulitan harus dipilih dari 1 sampai 5." };
    }
    const catatanSolusi = completion.catatanSolusi.trim();
    if (catatanSolusi.length < 5 || catatanSolusi.length > 5000) {
      return {
        error: "Catatan solusi harus berisi 5 sampai 5.000 karakter.",
      };
    }
  }
  if (context.role !== "admin" && ticket.it_id !== context.userId) {
    return { error: "Hanya IT yang mengambil tiket ini yang dapat mengubah status." };
  }

  const now = new Date().toISOString();
  const updates: {
    status: TicketStatus;
    diproses_pada?: string;
    selesai_pada?: string | null;
    ditutup_pada?: string | null;
    poin_kesulitan?: number;
    catatan_solusi?: string;
  } = { status: nextStatus };

  if (nextStatus === "diproses" && !ticket.diproses_pada) {
    updates.diproses_pada = now;
  }
  if (nextStatus === "selesai") {
    if (!completion) {
      return { error: "Data penyelesaian tiket tidak tersedia." };
    }
    updates.selesai_pada = now;
    updates.poin_kesulitan = completion.poinKesulitan;
    updates.catatan_solusi = completion.catatanSolusi.trim();
  }
  if (currentStatus === "selesai" && nextStatus !== "ditutup") {
    updates.selesai_pada = null;
  }
  if (nextStatus === "ditutup") updates.ditutup_pada = now;

  let updateQuery = context.supabase
    .from("tickets")
    .update(updates)
    .eq("id", ticketId)
    .eq("status", currentStatus);
  if (context.role !== "admin") {
    updateQuery = updateQuery.eq("it_id", context.userId);
  }

  const { data: updated, error: updateError } = await updateQuery
    .select("id")
    .maybeSingle();

  if (updateError) {
    return { error: pesanErrorAman(updateError, "Gagal mengubah status.") };
  }
  if (!updated) {
    return { error: "Tiket berubah di sesi lain. Muat ulang halaman." };
  }

  const waitingReason =
    nextStatus === "menunggu_user" && typeof options?.reason === "string"
      ? options.reason.trim().slice(0, 5000)
      : "";

  const eventsToInsert: Array<{
    ticket_id: string;
    aktor_id: string;
    jenis: "status" | "komentar";
    dari: string | null;
    ke: string;
  }> = [
    {
      ticket_id: ticketId,
      aktor_id: context.userId,
      jenis: "status",
      dari: currentStatus,
      ke: nextStatus,
    },
  ];

  let commentError: string | null = null;
  if (nextStatus === "menunggu_user" && waitingReason) {
    const { data: actorProfile } = await context.supabase
      .from("users")
      .select("nama")
      .eq("id", context.userId)
      .maybeSingle();

    const { error: insertCommentError } = await context.supabase
      .from("ticket_comments")
      .insert({
        ticket_id: ticketId,
        aktor_id: context.userId,
        penulis_nama: (actorProfile?.nama ?? "Tim IT").slice(0, 120),
        penulis_peran: context.role,
        is_internal: false,
        isi: waitingReason,
      });

    if (insertCommentError) {
      commentError = insertCommentError.message;
    }

    eventsToInsert.push({
      ticket_id: ticketId,
      aktor_id: context.userId,
      jenis: "komentar",
      dari: "publik",
      ke: waitingReason.slice(0, 140),
    });
  }

  const eventError = await writeEvents(context, eventsToInsert);

  let notificationError: string | null = null;
  if (nextStatus === "menunggu_user" && ticket.pembuat_id) {
    try {
      const admin = createAdminClient();
      const { data: creator } = await admin
        .from("users")
        .select("id, telegram_id")
        .eq("id", ticket.pembuat_id)
        .maybeSingle();
      if (creator) {
        await dispatchUserNotification({
          userId: creator.id,
          ticketId,
          jenis: "ticket_waiting_user",
          judul: `Menunggu respons Anda (${ticket.nomor_tiket})`,
          pesan: waitingReason
            ? waitingReason
            : `Tim IT menunggu informasi tambahan atau kesiapan remote Anda pada tiket ${ticket.nomor_tiket}.`,
          tautan: `/tiket/${ticketId}`,
          telegramId: creator.telegram_id,
        });
      }
    } catch (err) {
      console.error("Gagal mengirim notifikasi menunggu user:", err);
    }
  }
  if (nextStatus === "selesai") {
    await purgeRemoteScreenshots(ticketId).catch((err) => {
      console.error("Gagal membersihkan foto remote saat selesai:", err);
    });
    try {
      await notifTiketSelesai(ticketId);
    } catch (error) {
      notificationError =
        error instanceof Error
          ? error.message
          : "Notifikasi Telegram tiket selesai gagal.";
      console.error("Gagal mengirim notifikasi tiket selesai:", notificationError);
    }
  }

  revalidatePath("/tiket");
  revalidatePath("/antrian");
  revalidatePath("/dashboard");
  revalidatePath("/laporan");
  revalidatePath(`/tiket/${ticketId}`);

  const warnings = [
    commentError && `gagal menyimpan komentar alasan: ${commentError}`,
    eventError && `gagal menulis timeline: ${eventError}`,
    notificationError && `gagal mengirim notifikasi: ${notificationError}`,
  ].filter((warning): warning is string => Boolean(warning));

  if (warnings.length) {
    return {
      notice: `Status berhasil diubah, tetapi ${warnings.join("; ")}.`,
    };
  }
  return { notice: "Status tiket berhasil diubah." };
}

export async function tutupTiketOlehUser(
  ticketId: string,
  rating: number,
): Promise<ActionResult> {
  if (!uuidPattern.test(ticketId)) return { error: "ID tiket tidak valid." };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { error: "Rating harus 1-5." };
  }

  const auth = await requireAuthUser();
  if (!auth) return { error: "Belum login." };
  const { supabase, user } = auth;

  const { data: ticket, error: readError } = await supabase
    .from("tickets")
    .select("pembuat_id, status")
    .eq("id", ticketId)
    .maybeSingle();

  if (readError) return { error: pesanErrorAman(readError, "Gagal membaca tiket.") };
  if (!ticket) return { error: "Tiket tidak ditemukan." };
  if (ticket.pembuat_id !== user.id) {
    return { error: "Hanya pembuat tiket yang bisa menutup." };
  }
  if (ticket.status !== "selesai") {
    return { error: "Tiket belum selesai atau sudah ditutup." };
  }

  const { error: closeError } = await supabase.rpc("close_ticket_by_creator", {
    p_ticket_id: ticketId,
    p_rating: rating,
  });

  if (closeError) return { error: pesanErrorAman(closeError, "Gagal menutup tiket.") };

  revalidatePath(`/tiket/${ticketId}`);
  revalidatePath("/tiket");
  return { notice: "Tiket berhasil ditutup. Terima kasih atas rating Anda." };
}
