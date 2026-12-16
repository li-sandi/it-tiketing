import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getClientIp } from "@/lib/client-ip";
import { encryptSecret } from "@/lib/crypto";
import { checkSameOrigin } from "@/lib/csrf";
import { validateImageFile } from "@/lib/image-validation";
import {
  dispatchUserNotification,
  dispatchUsersNotification,
} from "@/lib/in-app-notifications";
import { checkEndpointRateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { escapeIlikePattern } from "@/lib/ilike";
import { pesanErrorAman } from "@/lib/pesan-error";
import { lampiranMasihMuat, PESAN_KUOTA_LAMPIRAN } from "@/lib/kuota-lampiran";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NO_STORE = { "Cache-Control": "no-store, private" };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

async function rollbackReplyArtifacts(
  admin: ReturnType<typeof createAdminClient>,
  artifacts: {
    uploadedAttachmentPath: string | null;
    insertedAttachmentId: string | null;
    insertedCredentialId: string | null;
    insertedCommentId?: string | null;
  },
) {
  if (artifacts.insertedCommentId) {
    await admin
      .from("ticket_comments")
      .delete()
      .eq("id", artifacts.insertedCommentId);
  }
  if (artifacts.insertedCredentialId) {
    await admin
      .from("remote_credentials")
      .delete()
      .eq("id", artifacts.insertedCredentialId);
  }
  if (artifacts.uploadedAttachmentPath) {
    await admin.storage
      .from("ticket-attachments")
      .remove([artifacts.uploadedAttachmentPath]);
  }
  if (artifacts.insertedAttachmentId) {
    await admin
      .from("attachments")
      .delete()
      .eq("id", artifacts.insertedAttachmentId);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const { token } = await params;
  if (!UUID_PATTERN.test(token)) return jsonError("Tiket tidak ditemukan.", 404);

  const rateLimit = await checkEndpointRateLimit({
    ip: getClientIp(request),
    bucket: "public-reply",
    limit: 30,
    windowMinutes: 15,
  });
  if (!rateLimit.success) {
    const secondsRemaining = Math.max(
      1,
      Math.ceil((rateLimit.reset - Date.now()) / 1000),
    );
    return NextResponse.json(
      { error: "Terlalu banyak percobaan balasan. Coba lagi nanti." },
      {
        status: 429,
        headers: {
          ...NO_STORE,
          ...(Number.isFinite(rateLimit.limit)
            ? { "X-RateLimit-Limit": String(rateLimit.limit) }
            : {}),
          ...(Number.isFinite(rateLimit.remaining)
            ? { "X-RateLimit-Remaining": String(rateLimit.remaining) }
            : {}),
          ...(Number.isFinite(secondsRemaining)
            ? { "Retry-After": String(secondsRemaining) }
            : {}),
        },
      },
    );
  }

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (err) {
    console.error(
      "Konfigurasi Supabase admin tidak tersedia untuk balasan tiket publik:",
      err instanceof Error ? err.message : err,
    );
    return jsonError("Gagal memproses balasan tiket.", 500);
  }

  const contentType = request.headers.get("content-type") ?? "";
  let rawIsi = "";
  let remoteApp: "anydesk" | "uv" | null = null;
  let remoteId = "";
  let remotePassword = "";
  let file: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return jsonError("Data balasan tidak valid.", 400);
    }
    const isiField = formData.get("isi");
    rawIsi = typeof isiField === "string" ? isiField.trim() : "";
    const appField = formData.get("remoteApp");
    remoteApp = appField === "anydesk" || appField === "uv" ? appField : null;
    const idField = formData.get("remoteId");
    remoteId = typeof idField === "string" ? idField.trim() : "";
    const passField = formData.get("remotePassword");
    remotePassword = typeof passField === "string" ? passField.trim() : "";
    const fileField = formData.get("file");
    if (fileField instanceof File && fileField.size > 0) {
      file = fileField;
    } else if (fileField && !(fileField instanceof File)) {
      return jsonError("Lampiran tidak valid.", 400);
    }
  } else {
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return jsonError("Data balasan tidak valid.", 400);
    }
    if (typeof payload !== "object" || payload === null) {
      return jsonError("Data balasan tidak valid.", 400);
    }

    const r = payload as Record<string, unknown>;
    rawIsi = typeof r.isi === "string" ? r.isi.trim() : "";
    remoteApp =
      r.remoteApp === "anydesk" || r.remoteApp === "uv" ? r.remoteApp : null;
    remoteId = typeof r.remoteId === "string" ? r.remoteId.trim() : "";
    remotePassword =
      typeof r.remotePassword === "string" ? r.remotePassword.trim() : "";
  }

  let validatedImage: Awaited<ReturnType<typeof validateImageFile>> | null = null;
  if (file) {
    validatedImage = await validateImageFile(file);
    if (!validatedImage.ok) {
      return jsonError(validatedImage.error, 400);
    }
  }

  const hasRemoteUpdate = Boolean(remoteApp && remotePassword);
  if (!rawIsi && !hasRemoteUpdate && !file) {
    return jsonError(
      "Isi pesan, lampiran gambar, atau pembaruan kredensial remote wajib diisi.",
      400,
    );
  }
  if (rawIsi.length > 5000) {
    return jsonError("Balasan maksimal 5.000 karakter.", 400);
  }
  if (remoteId.length > 120 || remotePassword.length > 200) {
    return jsonError("ID atau password remote terlalu panjang.", 400);
  }

  const { data: ticket, error: ticketError } = await admin
    .from("tickets")
    .select("id, nomor_tiket, pembuat_nama, nomor_aset, status, it_id")
    .eq("akses_token", token)
    .maybeSingle();

  if (ticketError) return jsonError("Gagal memuat data tiket.", 500);
  if (!ticket) return jsonError("Tiket tidak ditemukan.", 404);
  if (ticket.status === "selesai" || ticket.status === "ditutup") {
    return jsonError(
      "Tiket sudah selesai atau ditutup dan tidak dapat dibalas lagi.",
      400,
    );
  }

  let encryptedPassword: string | null = null;
  let resolvedRemoteId = remoteId;
  if (hasRemoteUpdate && remoteApp) {
    if (!resolvedRemoteId && ticket.nomor_aset) {
      const { data: asset } = await admin
        .from("assets")
        .select("anydesk_id, uv_id")
        .ilike("nomor_aset", escapeIlikePattern(ticket.nomor_aset))
        .maybeSingle();
      resolvedRemoteId =
        remoteApp === "anydesk" ? asset?.anydesk_id ?? "" : asset?.uv_id ?? "";
    }

    try {
      encryptedPassword = encryptSecret(remotePassword);
    } catch (err) {
      console.error("Gagal enkripsi password remote publik:", err);
      return jsonError("Konfigurasi enkripsi kredensial belum tersedia.", 500);
    }
  }

  let uploadedAttachmentPath: string | null = null;
  let insertedAttachmentId: string | null = null;
  let insertedCredentialId: string | null = null;

  if (file && validatedImage?.ok) {
    if (!(await lampiranMasihMuat(admin, ticket.id))) {
      return jsonError(PESAN_KUOTA_LAMPIRAN, 429);
    }
    const path = `tickets/${ticket.id}/${crypto.randomUUID()}.${validatedImage.format.extension}`;
    const { error: uploadError } = await admin.storage
      .from("ticket-attachments")
      .upload(path, file, {
        contentType: validatedImage.format.mimeType,
        upsert: false,
      });
    if (uploadError) {
      return jsonError(pesanErrorAman(uploadError, "Upload foto gagal."), 502);
    }
    uploadedAttachmentPath = path;

    const { data: insertedAtt, error: attachmentError } = await admin
      .from("attachments")
      .insert({
        ticket_id: ticket.id,
        path_file: path,
        jenis: "foto",
      })
      .select("id")
      .single();
    if (attachmentError || !insertedAtt) {
      await rollbackReplyArtifacts(admin, {
        uploadedAttachmentPath,
        insertedAttachmentId,
        insertedCredentialId,
      });
      return jsonError("Gagal menyimpan lampiran balasan.", 500);
    }
    insertedAttachmentId = insertedAtt.id;
  }

  if (hasRemoteUpdate && remoteApp && encryptedPassword) {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const { data: insertedCred, error: credError } = await admin
      .from("remote_credentials")
      .insert({
        ticket_id: ticket.id,
        aplikasi: remoteApp,
        remote_id: resolvedRemoteId || "-",
        password_terenkripsi: encryptedPassword,
        kedaluwarsa_pada: expiresAt,
      })
      .select("id")
      .single();
    if (credError || !insertedCred) {
      await rollbackReplyArtifacts(admin, {
        uploadedAttachmentPath,
        insertedAttachmentId,
        insertedCredentialId,
      });
      return jsonError("Gagal menyimpan kredensial remote terbaru.", 500);
    }
    insertedCredentialId = insertedCred.id;
  }

  // Re-verify ticket is not closed concurrently before writing the comment
  const { data: latestTicket, error: latestTicketError } = await admin
    .from("tickets")
    .select("status")
    .eq("id", ticket.id)
    .maybeSingle();
  if (latestTicketError) {
    await rollbackReplyArtifacts(admin, {
      uploadedAttachmentPath,
      insertedAttachmentId,
      insertedCredentialId,
    });
    return jsonError("Gagal memverifikasi status tiket.", 500);
  }
  if (
    !latestTicket ||
    latestTicket.status === "selesai" ||
    latestTicket.status === "ditutup"
  ) {
    await rollbackReplyArtifacts(admin, {
      uploadedAttachmentPath,
      insertedAttachmentId,
      insertedCredentialId,
    });
    return jsonError(
      "Tiket sudah selesai atau ditutup dan tidak dapat dibalas lagi.",
      400,
    );
  }

  const authorName = (ticket.pembuat_nama ?? "Pelapor Publik").slice(0, 120);
  const messageText =
    rawIsi ||
    (hasRemoteUpdate
      ? `Memperbarui akses remote ${remoteApp === "anydesk" ? "AnyDesk" : "UltraViewer"} untuk melanjutkan penanganan.`
      : "Melampirkan gambar tambahan.");

  const { data: comment, error: commentError } = await admin
    .from("ticket_comments")
    .insert({
      ticket_id: ticket.id,
      aktor_id: null,
      penulis_nama: authorName,
      penulis_peran: "pelapor",
      is_internal: false,
      isi: messageText,
    })
    .select("id, penulis_nama, penulis_peran, isi, dibuat_pada")
    .single();

  if (commentError || !comment) {
    await rollbackReplyArtifacts(admin, {
      uploadedAttachmentPath,
      insertedAttachmentId,
      insertedCredentialId,
    });
    return jsonError("Gagal menyimpan balasan pelapor.", 500);
  }

  const events: Array<{
    ticket_id: string;
    aktor_id: string | null;
    jenis: "komentar" | "status";
    dari: string | null;
    ke: string;
  }> = [
    {
      ticket_id: ticket.id,
      aktor_id: null,
      jenis: "komentar",
      dari: "publik",
      ke: messageText.slice(0, 140),
    },
  ];

  let resumedToDiproses = false;
  if (latestTicket.status === "menunggu_user") {
    const { data: updated, error: statusUpdateError } = await admin
      .from("tickets")
      .update({ status: "diproses" })
      .eq("id", ticket.id)
      .eq("status", "menunggu_user")
      .select("id")
      .maybeSingle();

    if (statusUpdateError) {
      await rollbackReplyArtifacts(admin, {
        uploadedAttachmentPath,
        insertedAttachmentId,
        insertedCredentialId,
        insertedCommentId: comment.id,
      });
      return jsonError("Gagal memperbarui status tiket.", 500);
    }

    if (updated) {
      resumedToDiproses = true;
      events.push({
        ticket_id: ticket.id,
        aktor_id: null,
        jenis: "status",
        dari: "menunggu_user",
        ke: "diproses",
      });
    } else {
      const { data: currentTicket } = await admin
        .from("tickets")
        .select("status")
        .eq("id", ticket.id)
        .maybeSingle();
      if (
        !currentTicket ||
        currentTicket.status === "selesai" ||
        currentTicket.status === "ditutup"
      ) {
        await rollbackReplyArtifacts(admin, {
          uploadedAttachmentPath,
          insertedAttachmentId,
          insertedCredentialId,
          insertedCommentId: comment.id,
        });
        return jsonError(
          "Tiket sudah selesai atau ditutup dan tidak dapat dibalas lagi.",
          400,
        );
      }
    }
  }

  await admin.from("ticket_events").insert(events);

  if (ticket.it_id) {
    const { data: assignee } = await admin
      .from("users")
      .select("id, telegram_id")
      .eq("id", ticket.it_id)
      .maybeSingle();
    if (assignee) {
      await dispatchUserNotification({
        userId: assignee.id,
        ticketId: ticket.id,
        jenis: resumedToDiproses ? "ticket_resumed" : "ticket_comment",
        judul: resumedToDiproses
          ? `Pelapor membalas ${ticket.nomor_tiket}`
          : `Komentar baru pada ${ticket.nomor_tiket}`,
        pesan: `${authorName}: ${messageText.slice(0, 160)}`,
        tautan: `/tiket/${ticket.id}`,
        telegramId: assignee.telegram_id,
      });
    }
  } else if (resumedToDiproses) {
    const { data: itUsers } = await admin
      .from("users")
      .select("id, telegram_id")
      .eq("peran", "it");
    await dispatchUsersNotification(
      (itUsers ?? []).map((itUser) => ({
        userId: itUser.id,
        ticketId: ticket.id,
        jenis: "ticket_resumed",
        judul: `Pelapor membalas ${ticket.nomor_tiket}`,
        pesan: `${authorName}: ${messageText.slice(0, 160)}`,
        tautan: `/tiket/${ticket.id}`,
        telegramId: itUser.telegram_id,
      })),
    );
  }

  revalidatePath(`/tiket/${ticket.id}`);
  if (resumedToDiproses) {
    revalidatePath("/antrian");
    revalidatePath("/tiket");
    revalidatePath("/dashboard");
  }

  return NextResponse.json(
    {
      ok: true,
      comment,
      resumedToDiproses,
      attachmentUploaded: Boolean(uploadedAttachmentPath),
    },
    { status: 201, headers: NO_STORE },
  );
}
