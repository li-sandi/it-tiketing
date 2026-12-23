"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAuthUser, type StrictAuthResult } from "@/lib/auth";
import { dispatchUserNotification } from "@/lib/in-app-notifications";
import {
  getNextTicketStatuses,
  type TicketStatus,
} from "@/lib/tiket-status";
import { notifApprovalDiperlukan, notifTiketSelesai } from "@/lib/notifikasi";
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
  // Semua tiket diperiksa IT dulu, jadi persetujuan GA dan stok tidak menahan
  // tombol Ambil. Keduanya baru berjalan setelah IT memutuskan butuh barang.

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

function cleanReason(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 1000) : "";
}

async function loadCreatorTicket(ticketId: string) {
  if (!uuidPattern.test(ticketId)) return { error: "ID tiket tidak valid." } as const;
  const auth = await requireAuthUser();
  if (!auth) return { error: "Belum login." } as const;
  const admin = createAdminClient();
  const { data: ticket, error } = await admin
    .from("tickets")
    .select("id, nomor_tiket, pembuat_id, it_id, status")
    .eq("id", ticketId)
    .maybeSingle();
  if (error) {
    console.error("Gagal membaca tiket untuk aksi pembuat:", error.message);
    return { error: "Gagal membaca tiket." } as const;
  }
  if (!ticket) return { error: "Tiket tidak ditemukan." } as const;
  if (ticket.pembuat_id !== auth.user.id) {
    return { error: "Hanya pembuat tiket yang bisa melakukan ini." } as const;
  }
  return { admin, user: auth.user, ticket } as const;
}

/** Pembuat membatalkan tiket yang belum diambil IT. */
export async function batalkanTiketOlehUser(
  ticketId: string,
  alasan: string,
): Promise<ActionResult> {
  const loaded = await loadCreatorTicket(ticketId);
  if ("error" in loaded) return { error: loaded.error };
  const { admin, user, ticket } = loaded;
  const reason = cleanReason(alasan);
  if (reason.length < 3) return { error: "Tulis alasan singkat pembatalan." };
  if (ticket.status !== "baru" || ticket.it_id) {
    return { error: "Tiket yang sudah diambil IT tidak bisa dibatalkan. Tulis komentar ke petugas." };
  }

  const { data: updated, error } = await admin
    .from("tickets")
    .update({ status: "ditutup", ditutup_pada: new Date().toISOString() })
    .eq("id", ticketId)
    .eq("status", "baru")
    .is("it_id", null)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Gagal membatalkan tiket:", error.message);
    return { error: "Gagal membatalkan tiket." };
  }
  if (!updated) return { error: "Tiket baru saja diambil IT. Muat ulang halaman." };

  await admin.from("ticket_events").insert({
    ticket_id: ticketId,
    aktor_id: user.id,
    jenis: "status",
    dari: "baru",
    ke: "ditutup",
  });
  await admin.from("ticket_comments").insert({
    ticket_id: ticketId,
    aktor_id: user.id,
    penulis_nama: user.email ?? "Pelapor",
    penulis_peran: "user",
    is_internal: false,
    isi: `Tiket dibatalkan oleh pelapor: ${reason}`,
  });

  revalidatePath(`/tiket/${ticketId}`);
  revalidatePath("/tiket");
  revalidatePath("/antrian");
  return { notice: "Tiket dibatalkan." };
}

/** Pembuat membuka lagi tiket berstatus selesai (sebelum ditutup) kalau masalah belum beres. */
export async function bukaUlangTiketOlehUser(
  ticketId: string,
  alasan: string,
): Promise<ActionResult> {
  const loaded = await loadCreatorTicket(ticketId);
  if ("error" in loaded) return { error: loaded.error };
  const { admin, user, ticket } = loaded;
  const reason = cleanReason(alasan);
  if (reason.length < 5) return { error: "Ceritakan singkat apa yang masih bermasalah." };
  if (ticket.status !== "selesai") {
    return { error: "Hanya tiket berstatus selesai yang bisa dibuka lagi." };
  }

  // Kembali ke petugas yang sama; kalau tidak ada petugas, masuk antrian lagi.
  const nextStatus = ticket.it_id ? "diproses" : "baru";
  const { data: updated, error } = await admin
    .from("tickets")
    .update({ status: nextStatus, selesai_pada: null })
    .eq("id", ticketId)
    .eq("status", "selesai")
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Gagal membuka ulang tiket:", error.message);
    return { error: "Gagal membuka ulang tiket." };
  }
  if (!updated) return { error: "Status tiket baru saja berubah. Muat ulang halaman." };

  await admin.from("ticket_events").insert({
    ticket_id: ticketId,
    aktor_id: user.id,
    jenis: "status",
    dari: "selesai",
    ke: nextStatus,
  });
  await admin.from("ticket_comments").insert({
    ticket_id: ticketId,
    aktor_id: user.id,
    penulis_nama: user.email ?? "Pelapor",
    penulis_peran: "user",
    is_internal: false,
    isi: `Tiket dibuka lagi oleh pelapor: ${reason}`,
  });

  if (ticket.it_id) {
    await dispatchUserNotification({
      userId: ticket.it_id,
      ticketId,
      jenis: "tiket_dibuka_ulang",
      judul: `Tiket ${ticket.nomor_tiket} dibuka lagi`,
      pesan: reason.slice(0, 200),
      tautan: `/tiket/${ticketId}`,
    }).catch((err) => console.error("Gagal notif buka ulang:", err));
  }

  revalidatePath(`/tiket/${ticketId}`);
  revalidatePath("/tiket");
  revalidatePath("/antrian");
  return { notice: "Tiket dibuka lagi dan dikembalikan ke tim IT." };
}

/** IT pemegang (atau admin) menyerahkan tiket ke petugas IT lain. */
export async function serahkanTiket(
  ticketId: string,
  itIdBaru: string,
  catatan: string,
): Promise<ActionResult> {
  if (!uuidPattern.test(ticketId) || !/^[0-9a-f-]{36}$/i.test(itIdBaru)) {
    return { error: "Data serah-terima tidak valid." };
  }
  const context = await getActionContext();
  if (isActionError(context)) return context;

  const admin = createAdminClient();
  const [{ data: ticket }, { data: target }] = await Promise.all([
    admin.from("tickets").select("id, nomor_tiket, it_id, status").eq("id", ticketId).maybeSingle(),
    admin.from("users").select("id, nama, peran").eq("id", itIdBaru).maybeSingle(),
  ]);
  if (!ticket) return { error: "Tiket tidak ditemukan." };
  if (!target || target.peran !== "it") return { error: "Petugas tujuan harus akun IT." };
  if (ticket.status === "selesai" || ticket.status === "ditutup" || !ticket.it_id) {
    return { error: "Hanya tiket yang sedang dipegang petugas yang bisa diserahkan." };
  }
  if (ticket.it_id === target.id) return { error: "Tiket sudah dipegang petugas itu." };
  if (context.role !== "admin" && ticket.it_id !== context.userId) {
    return { error: "Hanya petugas pemegang tiket atau admin yang bisa menyerahkan." };
  }

  const { data: updated, error } = await admin
    .from("tickets")
    .update({ it_id: target.id })
    .eq("id", ticketId)
    .eq("it_id", ticket.it_id)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Gagal menyerahkan tiket:", error.message);
    return { error: "Gagal menyerahkan tiket." };
  }
  if (!updated) return { error: "Pemegang tiket baru saja berubah. Muat ulang halaman." };

  const note = cleanReason(catatan);
  await admin.from("ticket_events").insert({
    ticket_id: ticketId,
    aktor_id: context.userId,
    jenis: "assign",
    dari: ticket.it_id,
    ke: target.id,
  });
  if (note) {
    await admin.from("ticket_comments").insert({
      ticket_id: ticketId,
      aktor_id: context.userId,
      penulis_nama: "Tim IT",
      penulis_peran: context.role,
      is_internal: true,
      isi: `Serah-terima ke ${target.nama}: ${note}`,
    });
  }
  await dispatchUserNotification({
    userId: target.id,
    ticketId,
    jenis: "tiket_diserahkan",
    judul: `Tiket ${ticket.nomor_tiket} diserahkan ke Anda`,
    pesan: note || "Silakan lanjutkan penanganan tiket ini.",
    tautan: `/tiket/${ticketId}`,
  }).catch((err) => console.error("Gagal notif serah-terima:", err));

  revalidatePath(`/tiket/${ticketId}`);
  revalidatePath("/antrian");
  revalidatePath("/dashboard");
  return { notice: `Tiket diserahkan ke ${target.nama}.` };
}

function revalidateBarang(ticketId: string) {
  revalidateTag("stocks", { expire: 0 });
  revalidatePath(`/tiket/${ticketId}`);
  revalidatePath("/tiket");
  revalidatePath("/antrian");
  revalidatePath("/dashboard");
  revalidatePath("/stok");
}

/**
 * IT pemegang tiket (atau admin) memutuskan tiket butuh barang. Stok dipesan
 * kalau ada; kalau kosong atau di luar daftar stok, pengadaan + persetujuan GA
 * dimulai. Aturannya ada di RPC putuskan_barang_tiket (migrasi 0045).
 */
export async function putuskanBarang(
  ticketId: string,
  input: { stockKode: string | null; barangNama: string; alasan: string },
): Promise<ActionResult> {
  if (!uuidPattern.test(ticketId)) return { error: "ID tiket tidak valid." };
  if (
    typeof input !== "object" ||
    input === null ||
    typeof input.alasan !== "string" ||
    typeof input.barangNama !== "string" ||
    (input.stockKode !== null && typeof input.stockKode !== "string")
  ) {
    return { error: "Data kebutuhan barang tidak valid." };
  }
  const context = await getActionContext();
  if (isActionError(context)) return context;

  const { data, error } = await createAdminClient().rpc("putuskan_barang_tiket", {
    p_ticket_id: ticketId,
    p_aktor_id: context.userId,
    p_alasan: input.alasan,
    p_stock_kode: input.stockKode,
    p_barang_nama: input.barangNama,
  });
  if (error) {
    return { error: pesanErrorAman(error, "Gagal menyimpan kebutuhan barang.") };
  }

  const hasil = data as {
    status: TicketStatus;
    approval_status: string;
    barang_nama: string;
  };
  let peringatan = "";
  if (hasil.approval_status === "menunggu") {
    try {
      const kirim = await notifApprovalDiperlukan(ticketId);
      const { data: gaUsers } = await createAdminClient()
        .from("users")
        .select("id")
        .eq("peran", "ga");
      // Telegram sudah dikirim di atas; ini untuk lonceng di aplikasi.
      await Promise.allSettled(
        (gaUsers ?? []).map((ga) =>
          dispatchUserNotification({
            userId: ga.id,
            ticketId,
            jenis: "approval_needed",
            judul: `Butuh persetujuan: ${hasil.barang_nama}`,
            pesan: `IT sudah memeriksa dan meminta ${hasil.barang_nama}.`,
            tautan: `/tiket/${ticketId}`,
          }),
        ),
      );
      if (kirim.failures.length) throw new Error(kirim.failures.join("; "));
    } catch (err) {
      console.error("Gagal memberi tahu GA soal kebutuhan barang:", err);
      peringatan = " Notifikasi ke GA gagal terkirim, jadi kabari GA langsung.";
    }
  }

  revalidateBarang(ticketId);

  if (hasil.status === "menunggu_pengadaan") {
    return {
      notice: `${hasil.barang_nama} perlu diadakan. Permintaan masuk ke GA dan SLA dijeda.${peringatan}`,
    };
  }
  if (hasil.approval_status === "menunggu") {
    return {
      notice: `${hasil.barang_nama} dipesan dari stok, menunggu persetujuan GA.${peringatan}`,
    };
  }
  return { notice: `${hasil.barang_nama} dipesan dari stok untuk tiket ini.` };
}

/** IT menemukan solusi lain: permintaan barang dibatalkan, stok dilepas. */
export async function batalkanBarang(ticketId: string): Promise<ActionResult> {
  if (!uuidPattern.test(ticketId)) return { error: "ID tiket tidak valid." };
  const context = await getActionContext();
  if (isActionError(context)) return context;

  const admin = createAdminClient();
  const { data: ticket } = await admin
    .from("tickets")
    .select("nomor_tiket, status, approval_status, barang_nama")
    .eq("id", ticketId)
    .maybeSingle();

  const { error } = await admin.rpc("batal_barang_tiket", {
    p_ticket_id: ticketId,
    p_aktor_id: context.userId,
  });
  if (error) {
    return { error: pesanErrorAman(error, "Gagal membatalkan kebutuhan barang.") };
  }

  // GA sudah diminta mengadakan barangnya, jadi harus tahu kalau tidak jadi.
  if (ticket?.status === "menunggu_pengadaan" || ticket?.approval_status === "menunggu") {
    const { data: gaUsers } = await admin
      .from("users")
      .select("id, telegram_id")
      .eq("peran", "ga");
    await Promise.allSettled(
      (gaUsers ?? []).map((ga) =>
        dispatchUserNotification({
          userId: ga.id,
          jenis: "barang_dibatalkan",
          judul: `Permintaan barang ${ticket.nomor_tiket} dibatalkan`,
          pesan: `IT membatalkan permintaan ${ticket.barang_nama ?? "barang"} karena ada solusi lain. Tidak perlu diadakan untuk tiket ini.`,
          tautan: "/stok",
          telegramId: ga.telegram_id,
        }),
      ),
    );
  }

  revalidateBarang(ticketId);
  return { notice: "Permintaan barang dibatalkan. Lanjutkan dengan solusi lain." };
}
