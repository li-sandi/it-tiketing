import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { checkSameOrigin } from "@/lib/csrf";
import { validateImageFile } from "@/lib/image-validation";
import { dispatchUserNotification, dispatchUsersNotification } from "@/lib/in-app-notifications";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { pesanErrorAman } from "@/lib/pesan-error";
import { lampiranMasihMuat, PESAN_KUOTA_LAMPIRAN } from "@/lib/kuota-lampiran";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NO_STORE = { "Cache-Control": "no-store" };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) return jsonError("ID tiket tidak valid.", 400);

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return jsonError("Belum login.", 401);

  const [{ data: profile }, { data: ticket, error: ticketError }] =
    await Promise.all([
      supabase.from("users").select("id, nama, peran").eq("id", user.id).maybeSingle(),
      supabase
        .from("tickets")
        .select("id, pembuat_id, approval_status")
        .eq("id", id)
        .maybeSingle(),
    ]);

  if (ticketError) return jsonError("Gagal memuat tiket.", 500);
  const role = profile?.peran ?? "user";
  const isStaff = role === "it" || role === "admin";
  const canGaView = role === "ga" && ticket?.approval_status !== "tidak_perlu";

  if (!ticket || (!isStaff && !canGaView && ticket.pembuat_id !== user.id)) {
    return jsonError("Tiket tidak ditemukan.", 404);
  }

  let query = supabase
    .from("ticket_comments")
    .select("id, ticket_id, aktor_id, penulis_nama, penulis_peran, is_internal, isi, dibuat_pada")
    .eq("ticket_id", id)
    .order("dibuat_pada", { ascending: true });

  if (!isStaff) {
    query = query.eq("is_internal", false);
  }

  const { data: comments, error: commentsError } = await query;
  if (commentsError) return jsonError("Gagal memuat diskusi tiket.", 500);

  return NextResponse.json(
    { comments: comments ?? [] },
    { headers: NO_STORE },
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const originErr = checkSameOrigin(request);
  if (originErr) return jsonError(originErr, 403);

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) return jsonError("ID tiket tidak valid.", 400);

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return jsonError("Belum login.", 401);

  const contentType = request.headers.get("content-type") ?? "";
  let rawIsi = "";
  let isInternalRequested = false;
  let file: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return jsonError("Data komentar tidak valid.", 400);
    }
    const isiField = formData.get("isi");
    rawIsi = typeof isiField === "string" ? isiField.trim() : "";
    isInternalRequested = formData.get("isInternal") === "true";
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
      return jsonError("Data komentar tidak valid.", 400);
    }
    if (typeof payload !== "object" || payload === null) {
      return jsonError("Data komentar tidak valid.", 400);
    }
    const record = payload as Record<string, unknown>;
    rawIsi = typeof record.isi === "string" ? record.isi.trim() : "";
    isInternalRequested = record.isInternal === true;
  }

  let validatedImage: Awaited<ReturnType<typeof validateImageFile>> | null = null;
  if (file) {
    validatedImage = await validateImageFile(file);
    if (!validatedImage.ok) {
      return jsonError(validatedImage.error, 400);
    }
  }

  if ((!rawIsi && !file) || rawIsi.length > 5000) {
    return jsonError("Isi komentar harus 1 sampai 5.000 karakter.", 400);
  }
  const isi = rawIsi || "Melampirkan gambar.";

  const [{ data: profile }, { data: ticket, error: ticketError }] =
    await Promise.all([
      supabase.from("users").select("id, nama, peran").eq("id", user.id).maybeSingle(),
      supabase
        .from("tickets")
        .select("id, nomor_tiket, pembuat_id, it_id, status, approval_status")
        .eq("id", id)
        .maybeSingle(),
    ]);

  if (ticketError) return jsonError("Gagal membaca tiket.", 500);
  const role = (profile?.peran ?? "user") as "user" | "it" | "admin" | "ga";
  const isStaff = role === "it" || role === "admin";
  const canGaView = role === "ga" && ticket?.approval_status !== "tidak_perlu";

  if (!ticket || (!isStaff && !canGaView && ticket.pembuat_id !== user.id)) {
    return jsonError("Tiket tidak ditemukan.", 404);
  }

  if (ticket.status === "ditutup") {
    return jsonError("Tiket sudah ditutup dan tidak dapat menerima komentar baru.", 400);
  }

  const isInternal = isStaff && isInternalRequested;
  const authorName = (profile?.nama ?? user.email ?? "Pengguna").slice(0, 120);

  let admin: ReturnType<typeof createAdminClient> | null = null;
  try {
    admin = createAdminClient();
  } catch {
    admin = null;
  }

  let uploadedAttachmentPath: string | null = null;
  let insertedAttachmentId: string | null = null;
  if (file && validatedImage?.ok) {
    if (!admin) {
      return jsonError("Layanan penyimpanan lampiran belum tersedia.", 500);
    }
    if (!(await lampiranMasihMuat(admin, id))) {
      return jsonError(PESAN_KUOTA_LAMPIRAN, 429);
    }
    const path = `tickets/${id}/${crypto.randomUUID()}.${validatedImage.format.extension}`;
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
        ticket_id: id,
        path_file: path,
        jenis: "foto",
      })
      .select("id")
      .single();

    if (attachmentError || !insertedAtt) {
      await admin.storage.from("ticket-attachments").remove([path]);
      return jsonError(
        `Metadata lampiran gagal disimpan: ${attachmentError?.message ?? "kesalahan database"}`,
        500,
      );
    }
    insertedAttachmentId = insertedAtt.id;
  }

  const { data: insertedComment, error: insertError } = await supabase
    .from("ticket_comments")
    .insert({
      ticket_id: id,
      aktor_id: user.id,
      penulis_nama: authorName,
      penulis_peran: role,
      is_internal: isInternal,
      isi,
    })
    .select("id, ticket_id, aktor_id, penulis_nama, penulis_peran, is_internal, isi, dibuat_pada")
    .single();

  if (insertError || !insertedComment) {
    if (admin && uploadedAttachmentPath) {
      await admin.storage
        .from("ticket-attachments")
        .remove([uploadedAttachmentPath]);
      if (insertedAttachmentId) {
        await admin.from("attachments").delete().eq("id", insertedAttachmentId);
      }
    }
    return jsonError(
      `Gagal mengirim komentar: ${insertError?.message ?? "kesalahan database"}`,
      500,
    );
  }

  const eventsToWrite: Array<{
    ticket_id: string;
    aktor_id: string;
    jenis: "komentar" | "status";
    dari: string | null;
    ke: string;
  }> = [
    {
      ticket_id: id,
      aktor_id: user.id,
      jenis: "komentar",
      dari: isInternal ? "internal" : "publik",
      ke: isi.slice(0, 140),
    },
  ];

  let resumedToDiproses = false;
  if (
    ticket.status === "menunggu_user" &&
    !isInternal &&
    ticket.pembuat_id === user.id &&
    admin
  ) {
    const { data: updated } = await admin
      .from("tickets")
      .update({ status: "diproses" })
      .eq("id", id)
      .eq("status", "menunggu_user")
      .select("id")
      .maybeSingle();

    if (updated) {
      resumedToDiproses = true;
      eventsToWrite.push({
        ticket_id: id,
        aktor_id: user.id,
        jenis: "status",
        dari: "menunggu_user",
        ke: "diproses",
      });
    }
  }

  if (admin) {
    await admin.from("ticket_events").insert(eventsToWrite);

    if (resumedToDiproses) {
      if (ticket.it_id) {
        const { data: assignee } = await admin
          .from("users")
          .select("id, telegram_id")
          .eq("id", ticket.it_id)
          .maybeSingle();
        if (assignee) {
          await dispatchUserNotification({
            userId: assignee.id,
            ticketId: id,
            jenis: "ticket_resumed",
            judul: `Pelapor membalas ${ticket.nomor_tiket}`,
            pesan: `${authorName} membalas tiket dan status kembali ke Diproses: "${isi.slice(0, 120)}"`,
            tautan: `/tiket/${id}`,
            telegramId: assignee.telegram_id,
          });
        }
      } else {
        const { data: itUsers } = await admin
          .from("users")
          .select("id, telegram_id")
          .eq("peran", "it");
        await dispatchUsersNotification(
          (itUsers ?? []).map((itUser) => ({
            userId: itUser.id,
            ticketId: id,
            jenis: "ticket_resumed",
            judul: `Pelapor membalas ${ticket.nomor_tiket}`,
            pesan: `${authorName} membalas tiket dan status kembali ke Diproses: "${isi.slice(0, 120)}"`,
            tautan: `/tiket/${id}`,
            telegramId: itUser.telegram_id,
          })),
        );
      }
    } else if (isStaff && !isInternal && ticket.pembuat_id && ticket.pembuat_id !== user.id) {
      const { data: creator } = await admin
        .from("users")
        .select("id, telegram_id")
        .eq("id", ticket.pembuat_id)
        .maybeSingle();
      if (creator) {
        await dispatchUserNotification({
          userId: creator.id,
          ticketId: id,
          jenis: "ticket_comment",
          judul: `Balasan IT pada ${ticket.nomor_tiket}`,
          pesan: `${authorName}: ${isi.slice(0, 160)}`,
          tautan: `/tiket/${id}`,
          telegramId: creator.telegram_id,
        });
      }
    } else if (!isStaff && !isInternal && ticket.it_id && ticket.it_id !== user.id) {
      const { data: assignee } = await admin
        .from("users")
        .select("id, telegram_id")
        .eq("id", ticket.it_id)
        .maybeSingle();
      if (assignee) {
        await dispatchUserNotification({
          userId: assignee.id,
          ticketId: id,
          jenis: "ticket_comment",
          judul: `Komentar baru pada ${ticket.nomor_tiket}`,
          pesan: `${authorName}: ${isi.slice(0, 160)}`,
          tautan: `/tiket/${id}`,
          telegramId: assignee.telegram_id,
        });
      }
    }
  }

  revalidatePath(`/tiket/${id}`);
  if (resumedToDiproses) {
    revalidatePath("/antrian");
    revalidatePath("/tiket");
    revalidatePath("/dashboard");
  }

  return NextResponse.json(
    {
      ok: true,
      comment: insertedComment,
      resumedToDiproses,
      attachmentUploaded: Boolean(uploadedAttachmentPath),
    },
    { status: 201, headers: NO_STORE },
  );
}
