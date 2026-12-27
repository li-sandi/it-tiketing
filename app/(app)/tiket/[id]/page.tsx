import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import ApprovalActions from "@/components/tiket/ApprovalActions";
import BarangPanel from "@/components/tiket/BarangPanel";
import AttachmentGallery from "@/components/tiket/AttachmentGallery";
import CreatorTicketActions from "@/components/tiket/CreatorTicketActions";
import HandoverForm from "@/components/tiket/HandoverForm";
import InsidenMassalPanel from "@/components/tiket/InsidenMassalPanel";
import MergeTicketPanel from "@/components/tiket/MergeTicketPanel";
import PromoteWikiButton from "@/components/tiket/PromoteWikiButton";
import RemoteCredentialPanel from "@/components/tiket/RemoteCredentialPanel";
import SlaTimer from "@/components/tiket/SlaTimer";
import { PrioritasBadge, StatusBadge } from "@/components/tiket/StatusBadge";
import StockConsumeButton from "@/components/tiket/StockConsumeButton";
import TicketActions from "@/components/tiket/TicketActions";
import TicketThread, { type TicketCommentItem } from "@/components/tiket/TicketThread";
import UserRatingForm from "@/components/tiket/UserRatingForm";
import MarkdownSteps from "@/components/ui/MarkdownSteps";
import { getCurrentUserProfile } from "@/lib/auth";
import { getCategoryById } from "@/lib/data/categories";
import { getSiteById } from "@/lib/data/sites";
import { getInsidenMassal } from "@/lib/settings";
import { getInventoryStocks, getStockByKode } from "@/lib/data/stocks";
import { getWikiArticles } from "@/lib/data/wiki";
import { formatProcurementEstimate, stokBebas } from "@/lib/stok";
import { createClient } from "@/lib/supabase/server";
import {
  isTicketStatus,
  ticketStatusLabels,
  type TicketStatus,
} from "@/lib/tiket-status";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function formatDate(value: string | null) {
  if (!value) return "Belum ditetapkan";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function describeEvent(event: {
  jenis: string;
  dari: string | null;
  ke: string | null;
}) {
  if (event.jenis === "assign") return "Tiket ditugaskan ke IT";
  if (event.jenis === "status") {
    const from =
      event.dari && isTicketStatus(event.dari)
        ? ticketStatusLabels[event.dari]
        : event.dari ?? "Baru";
    const to =
      event.ke && isTicketStatus(event.ke)
        ? ticketStatusLabels[event.ke]
        : event.ke ?? "-";
    return `Status berubah: ${from} ke ${to}`;
  }
  if (event.jenis === "komentar") return "Komentar ditambahkan";
  if (event.jenis === "kredensial_dilihat") return "Kredensial remote dibuka";
  if (event.jenis === "aging") return `Prioritas naik otomatis: ${event.dari} ke ${event.ke}`;
  if (event.jenis === "merge") return `Penggabungan tiket: ${event.dari} ke ${event.ke}`;
  if (event.jenis === "approval") return `Persetujuan GA/Admin: ${event.ke}`;
  if (event.jenis === "barang") {
    return event.ke === "dibatalkan"
      ? `Permintaan ${event.dari ?? "barang"} dibatalkan IT`
      : `IT memutuskan butuh barang: ${event.ke}`;
  }
  return "Perubahan tiket";
}

function TicketDetailSkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="space-y-3 rounded-xl border bg-[var(--surface)] p-5 shadow-xs sm:p-6">
        <div className="h-5 w-48 rounded bg-[var(--surface-muted)]" />
        <div className="h-7 w-72 rounded bg-[var(--surface-muted)]" />
      </div>
      <div className="grid gap-4 rounded-xl border bg-[var(--surface)] p-5 shadow-xs sm:grid-cols-2">
        <div className="h-12 rounded bg-[var(--surface-muted)]" />
        <div className="h-12 rounded bg-[var(--surface-muted)]" />
        <div className="h-12 rounded bg-[var(--surface-muted)]" />
        <div className="h-12 rounded bg-[var(--surface-muted)]" />
      </div>
      <div className="h-32 rounded-xl border bg-[var(--surface)] p-5 shadow-xs" />
      <div className="h-40 rounded-xl border bg-[var(--surface)] p-5 shadow-xs" />
    </div>
  );
}

function EventsSkeleton() {
  return (
    <section className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
      <h2 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
        Riwayat Aktivitas
      </h2>
      <div className="animate-pulse space-y-2.5">
        <div className="h-5 w-3/4 rounded bg-[var(--surface-muted)]" />
        <div className="h-5 w-2/3 rounded bg-[var(--surface-muted)]" />
      </div>
    </section>
  );
}

async function TicketBarangPanel({
  ticket,
  saranKode,
  bolehMengatur,
}: {
  ticket: {
    id: string;
    status: string;
    stock_kode: string | null;
    approval_status: string | null;
    barang_nama: string | null;
    barang_alasan: string | null;
  };
  saranKode: string | null;
  bolehMengatur: boolean;
}) {
  const supabase = await createClient();
  const [{ data: reservasi }, stocks] = await Promise.all([
    supabase
      .from("stock_reservations")
      .select("status")
      .eq("ticket_id", ticket.id)
      .maybeSingle(),
    getInventoryStocks().catch(() => []),
  ]);

  const menungguBarang = ticket.status === "menunggu_pengadaan";
  const menungguGa = ticket.approval_status === "menunggu";
  const dipesan = reservasi?.status === "aktif";
  const stok = stocks.find((item) => item.kode === ticket.stock_kode);

  let keterangan = "Satu unit sudah dipesan dari stok untuk tiket ini.";
  if (menungguBarang) {
    keterangan = menungguGa
      ? "Menunggu persetujuan dan pengadaan dari GA."
      : "Menunggu barang datang. Setelah barang ada, ubah status tiket ke Diproses.";
  } else if (menungguGa) {
    keterangan = "Sudah dipesan dari stok, menunggu persetujuan GA sebelum diambil.";
  }

  return (
    <>
      <BarangPanel
        // Isian form dimulai ulang setiap permintaan dibuat atau dibatalkan.
        key={`${ticket.status}-${reservasi?.status ?? "-"}-${ticket.barang_nama ?? "-"}`}
        ticketId={ticket.id}
        permintaan={
          menungguBarang || menungguGa || dipesan
            ? {
                nama: ticket.barang_nama ?? stok?.nama ?? "Barang",
                alasan: ticket.barang_alasan,
                keterangan,
              }
            : null
        }
        bolehMemutuskan={bolehMengatur && ticket.status === "diproses"}
        bolehMembatalkan={bolehMengatur}
        stok={stocks.map((item) => ({
          kode: item.kode,
          nama: item.nama,
          satuan: item.satuan,
          bebas: stokBebas(item),
        }))}
        saranKode={saranKode}
      />
      {stok && !menungguBarang && !menungguGa && (dipesan || reservasi?.status === "dipakai") && (
        <StockConsumeButton
          ticketId={ticket.id}
          stockKode={stok.kode}
          stockNama={stok.nama}
          availableCount={stok.jumlah_stok}
          satuan={stok.satuan}
          alreadyConsumed={reservasi?.status === "dipakai"}
        />
      )}
    </>
  );
}

async function TicketAttachmentsPanel({ ticketId }: { ticketId: string }) {
  const supabase = await createClient();
  const { data: attachments, error: attachmentsError } = await supabase
    .from("attachments")
    .select("id, path_file, jenis")
    .eq("ticket_id", ticketId)
    .neq("jenis", "foto_remote")
    .order("diunggah_pada", { ascending: true });

  if (attachmentsError) {
    return (
      <section className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
        <h2 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
          Lampiran
        </h2>
        <p role="alert" className="text-sm text-red-700">
          Gagal memuat data lampiran: {attachmentsError.message}
        </p>
      </section>
    );
  }

  if (!attachments || attachments.length === 0) {
    return null;
  }

  const attachmentsWithUrl = await Promise.all(
    attachments.map(async (attachment) => {
      const { data, error } = await supabase.storage
        .from("ticket-attachments")
        .createSignedUrl(attachment.path_file, 3600);
      return {
        ...attachment,
        url: data?.signedUrl ?? null,
        error: error?.message ?? null,
      };
    }),
  );

  return (
    <AttachmentGallery
      attachments={attachmentsWithUrl.map((a) => ({
        id: a.id,
        url: a.url,
        error: a.error,
        caption: "Lampiran foto tiket",
      }))}
    />
  );
}

async function TicketThreadPanel({
  ticketId,
  status,
  isStaff,
  isCreator,
  canUpdateRemote,
}: {
  ticketId: string;
  status: string;
  isStaff: boolean;
  isCreator: boolean;
  canUpdateRemote: boolean;
}) {
  const supabase = await createClient();
  let query = supabase
    .from("ticket_comments")
    .select(
      "id, ticket_id, aktor_id, penulis_nama, penulis_peran, is_internal, isi, dibuat_pada",
    )
    .eq("ticket_id", ticketId)
    .order("dibuat_pada", { ascending: true });

  if (!isStaff) {
    query = query.eq("is_internal", false);
  }

  const { data: comments } = await query;

  return (
    <TicketThread
      ticketId={ticketId}
      initialComments={(comments ?? []) as TicketCommentItem[]}
      status={status}
      isStaff={isStaff}
      isCreator={isCreator}
      canUpdateRemote={canUpdateRemote}
    />
  );
}

async function TicketRemotePanel({ ticketId }: { ticketId: string }) {
  const supabase = await createClient();
  const [{ count: remoteCount }, { count: remotePhotoCount }] =
    await Promise.all([
      supabase
        .from("remote_credentials")
        .select("id", { count: "exact", head: true })
        .eq("ticket_id", ticketId),
      supabase
        .from("attachments")
        .select("id", { count: "exact", head: true })
        .eq("ticket_id", ticketId)
        .eq("jenis", "foto_remote"),
    ]);

  return (
    <RemoteCredentialPanel
      ticketId={ticketId}
      initialCount={remoteCount ?? 0}
      remotePhotoCount={remotePhotoCount ?? 0}
    />
  );
}

async function TicketInsidenPanel({ ticketId }: { ticketId: string }) {
  const insiden = await getInsidenMassal();
  return (
    <InsidenMassalPanel
      ticketId={ticketId}
      adalahInduk={insiden.aktif && insiden.induk_id === ticketId}
      adaInsidenLain={insiden.aktif && insiden.induk_id !== ticketId}
      judulAktif={insiden.aktif ? insiden.judul : null}
      dimulaiPada={insiden.dimulai_pada}
    />
  );
}

async function TicketMergePanel({
  ticketId,
  categoryId,
  seedEntries,
}: {
  ticketId: string;
  categoryId: string;
  seedEntries: Array<[string, string]>;
}) {
  const supabase = await createClient();
  const { data: mergeCandidatesRaw } = await supabase
    .from("tickets")
    .select("id, nomor_tiket, deskripsi, prioritas, pembuat_id, pembuat_nama")
    .eq("category_id", categoryId)
    .is("digabung_ke_id", null)
    .neq("id", ticketId)
    .in("status", ["baru", "diproses", "menunggu_user", "menunggu_pengadaan"])
    .order("dibuat_pada", { ascending: false })
    .limit(20);

  if (!mergeCandidatesRaw?.length) return null;

  const namesById = new Map(seedEntries);
  const missingCreatorIds = Array.from(
    new Set(
      mergeCandidatesRaw
        .map((c) => c.pembuat_id)
        .filter((uid): uid is string => Boolean(uid) && !namesById.has(uid)),
    ),
  );

  if (missingCreatorIds.length > 0) {
    const { data: extraUsers } = await supabase
      .from("users")
      .select("id, nama")
      .in("id", missingCreatorIds);
    for (const u of extraUsers ?? []) {
      namesById.set(u.id, u.nama);
    }
  }

  const mergeCandidates = mergeCandidatesRaw.map((c) => ({
    id: c.id,
    nomor_tiket: c.nomor_tiket,
    deskripsi: c.deskripsi,
    prioritas: c.prioritas,
    pembuat: c.pembuat_nama ?? namesById.get(c.pembuat_id) ?? "Pelapor",
  }));

  return (
    <MergeTicketPanel
      parentTicketId={ticketId}
      candidates={mergeCandidates}
    />
  );
}

async function TicketEventsPanel({
  ticketId,
  seedEntries,
}: {
  ticketId: string;
  seedEntries: Array<[string, string]>;
}) {
  const supabase = await createClient();
  const { data: events, error: eventsError } = await supabase
    .from("ticket_events")
    .select("id, jenis, dari, ke, waktu, aktor_id")
    .eq("ticket_id", ticketId)
    .order("waktu", { ascending: true });

  const namesById = new Map(seedEntries);
  const missingActorIds = Array.from(
    new Set(
      (events ?? [])
        .map((event) => event.aktor_id)
        .filter((uid): uid is string => Boolean(uid) && !namesById.has(uid)),
    ),
  );

  const { data: relatedProfiles, error: relatedProfilesError } =
    missingActorIds.length > 0
      ? await supabase
          .from("users")
          .select("id, nama")
          .in("id", missingActorIds)
      : { data: [], error: null };

  for (const relatedProfile of relatedProfiles ?? []) {
    namesById.set(relatedProfile.id, relatedProfile.nama);
  }

  return (
    <section className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
      <h2 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
        Riwayat Aktivitas
      </h2>
      {eventsError ? (
        <p role="alert" className="text-sm text-red-700">
          Gagal memuat timeline: {eventsError.message}
        </p>
      ) : !events?.length ? (
        <p className="text-sm text-[var(--muted)]">Belum ada aktivitas.</p>
      ) : (
        <ul className="space-y-2.5 text-sm">
          {events.map((event) => (
            <li
              key={event.id}
              className="flex flex-wrap gap-x-2 gap-y-0.5 border-b pb-2 last:border-b-0 last:pb-0"
            >
              <span className="text-xs text-[var(--muted)]">
                {formatDate(event.waktu)}
              </span>
              <span className="text-sm text-[var(--secondary)]">
                <strong className="text-[var(--foreground)]">
                  {event.aktor_id
                    ? namesById.get(event.aktor_id) ?? "Pengguna"
                    : "Sistem"}
                </strong>{" "}
                · {describeEvent(event)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {relatedProfilesError && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          Gagal memuat nama pengguna terkait: {relatedProfilesError.message}
        </p>
      )}
    </section>
  );
}

async function TicketDetailCore({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();

  const [profile, supabase] = await Promise.all([
    getCurrentUserProfile(),
    createClient(),
  ]);
  if (!profile) redirect("/login");

  const role = profile.peran ?? "user";
  const isStaff = role === "it" || role === "admin";
  const isApprover = role === "ga" || role === "admin";

  const { data: ticket, error: ticketError } = await supabase
    .from("tickets")
    .select(
      "id, nomor_tiket, pembuat_id, pembuat_nama, pembuat_id_karyawan, pembuat_kontak, site_id, category_id, deskripsi, prioritas, prioritas_awal, aging_level, jumlah_user_terdampak, jumlah_task, kunjungan_pada, nomor_aset, penanganan, status, it_id, digabung_ke_id, approval_status, approval_catatan, rekomendasi_upgrade_ram, estimasi_pengadaan, stock_kode, barang_nama, barang_alasan, sla_paused_at, dibuat_pada, diproses_pada, selesai_pada, ditutup_pada, poin_kesulitan, catatan_solusi, rating, sla_respon_batas, sla_resolusi_batas",
    )
    .eq("id", id)
    .maybeSingle();

  if (ticketError) {
    return (
      <p
        role="alert"
        className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
      >
        Gagal memuat tiket: {ticketError.message}
      </p>
    );
  }

  const canGaView = role === "ga" && ticket?.approval_status !== "tidak_perlu";
  if (!ticket || (!isStaff && !canGaView && ticket.pembuat_id !== profile.id)) {
    notFound();
  }
  const isCreator = ticket.pembuat_id === profile.id;
  const { data: itStaffRows } = isStaff
    ? await supabase.from("users").select("id, nama").eq("peran", "it").order("nama")
    : { data: [] as Array<{ id: string; nama: string }> };
  const itStaff = (itStaffRows ?? []) as Array<{ id: string; nama: string }>;

  const coreIds = Array.from(
    new Set(
      [ticket.pembuat_id, ticket.it_id].filter(
        (uid): uid is string => Boolean(uid) && uid !== profile.id,
      ),
    ),
  );

  const [categoryResult, siteResult, stockItem, { data: coreUsers }, wikiTemplates] =
    await Promise.all([
      getCategoryById(ticket.category_id).then(
        (data) => ({ data, error: null as string | null }),
        (err: unknown) => ({
          data: null,
          error: err instanceof Error ? err.message : "Gagal memuat kategori.",
        }),
      ),
      ticket.site_id
        ? getSiteById(ticket.site_id).then(
            (data) => ({ data, error: null as string | null }),
            (err: unknown) => ({
              data: null,
              error: err instanceof Error ? err.message : "Gagal memuat site.",
            }),
          )
        : Promise.resolve({ data: null, error: null as string | null }),
      ticket.stock_kode &&
      (isStaff || isApprover || ticket.status === "menunggu_pengadaan")
        ? getStockByKode(ticket.stock_kode).catch(() => null)
        : Promise.resolve(null),
      coreIds.length > 0
        ? supabase.from("users").select("id, nama").in("id", coreIds)
        : Promise.resolve({ data: [] }),
      isStaff
        ? getWikiArticles({ includeDrafts: false, includeInternal: true })
            .then((rows) =>
              rows.map((row) => ({
                id: row.id,
                judul: row.judul,
                grup: row.grup,
                solusi: row.solusi,
              })),
            )
            .catch(() => [])
        : Promise.resolve([]),
    ]);

  const category = categoryResult.data;
  const categoryError = categoryResult.error;
  const site = siteResult.data;
  const siteError = siteResult.error;

  const seedNames = new Map<string, string>();
  seedNames.set(profile.id, profile.nama);
  for (const u of coreUsers ?? []) {
    seedNames.set(u.id, u.nama);
  }
  const seedEntries = Array.from(seedNames.entries());

  const creatorName = ticket.pembuat_id
    ? seedNames.get(ticket.pembuat_id) ?? "Pengguna"
    : ticket.pembuat_nama ?? "Pelapor Publik";

  const status = ticket.status as TicketStatus;
  const mayViewRemoteIds =
    isStaff && (role === "admin" || ticket.it_id === profile.id);
  const canMerge =
    isStaff &&
    !ticket.digabung_ke_id &&
    !["selesai", "ditutup"].includes(status);

  return (
    <>
      <div className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-xs font-semibold tabular-nums text-[var(--muted)]">
            {ticket.nomor_tiket}
          </span>
          <PrioritasBadge prioritas={ticket.prioritas} />
          <StatusBadge status={ticket.status} />
          {(ticket.aging_level ?? 0) > 0 && (
            <span className="rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
              Aging (awal {ticket.prioritas_awal ?? ticket.prioritas})
            </span>
          )}
          {ticket.digabung_ke_id && (
            <Link
              href={`/tiket/${ticket.digabung_ke_id}`}
              className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 underline"
            >
              Digabung ke tiket induk
            </Link>
          )}
        </div>
        <h2 className="mt-3 text-xl font-bold text-[var(--foreground)]">
          {categoryError ? "Kategori" : category?.nama ?? "Kategori"}
        </h2>
        {category?.grup && (
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            Kelompok: {category.grup}
          </p>
        )}
        {categoryError && (
          <p role="alert" className="mt-1 text-sm text-red-700">
            Gagal memuat kategori: {categoryError}
          </p>
        )}
      </div>

      <section className="grid gap-4 rounded-xl border bg-[var(--surface)] p-5 shadow-xs sm:grid-cols-2">
        <div>
          <p className="text-xs font-medium text-[var(--muted)]">Pembuat</p>
          <p className="mt-0.5 text-sm font-medium text-[var(--foreground)]">
            {creatorName}
            {!ticket.pembuat_id && (
              <span className="ml-1.5 rounded-md bg-[var(--surface-muted)] px-1.5 py-0.5 text-xs text-[var(--muted)]">
                Publik
              </span>
            )}
          </p>
          {ticket.pembuat_id_karyawan && (isStaff || isApprover) && (
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              ID karyawan: {ticket.pembuat_id_karyawan}
            </p>
          )}
          {ticket.pembuat_kontak && (isStaff || isApprover) && (
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Kontak: {ticket.pembuat_kontak}
            </p>
          )}
        </div>
        <div>
          <p className="text-xs font-medium text-[var(--muted)]">Site</p>
          {siteError ? (
            <p role="alert" className="mt-0.5 text-sm text-red-700">
              Gagal memuat site: {siteError}
            </p>
          ) : (
            <p className="mt-0.5 text-sm font-medium">{site?.nama ?? "-"}</p>
          )}
        </div>
        <div>
          <p className="text-xs font-medium text-[var(--muted)]">Dibuat</p>
          <p className="mt-0.5 text-sm font-medium">{formatDate(ticket.dibuat_pada)}</p>
        </div>
        <div>
          <p className="text-xs font-medium text-[var(--muted)]">Penanganan</p>
          <p className="mt-0.5 text-sm font-medium">
            {ticket.penanganan === "remote" ? "Remote" : "Onsite"}
          </p>
        </div>
        {ticket.jumlah_user_terdampak != null && (
          <div>
            <p className="text-xs font-medium text-[var(--muted)]">User terdampak</p>
            <p className="mt-0.5 text-sm font-medium tabular-nums">
              {ticket.jumlah_user_terdampak}
            </p>
          </div>
        )}
        {ticket.jumlah_task != null && (
          <div>
            <p className="text-xs font-medium text-[var(--muted)]">Jumlah task</p>
            <p className="mt-0.5 text-sm font-medium tabular-nums">
              {ticket.jumlah_task}
            </p>
          </div>
        )}
        {ticket.kunjungan_pada && (
          <div>
            <p className="text-xs font-medium text-[var(--muted)]">Tanggal kunjungan</p>
            <p className="mt-0.5 text-sm font-medium">
              {new Date(`${ticket.kunjungan_pada}T00:00:00.000Z`).toLocaleDateString(
                "id-ID",
                { dateStyle: "long", timeZone: "UTC" },
              )}
            </p>
          </div>
        )}
        {ticket.nomor_aset && (
          <div>
            <p className="text-xs font-medium text-[var(--muted)]">Nomor aset</p>
            <p className="mt-0.5 font-mono text-sm font-medium">{ticket.nomor_aset}</p>
          </div>
        )}
        {ticket.it_id && (
          <div>
            <p className="text-xs font-medium text-[var(--muted)]">Ditangani oleh</p>
            <p className="mt-0.5 text-sm font-medium">
              {seedNames.get(ticket.it_id) ?? "IT"}
            </p>
          </div>
        )}
        {ticket.rekomendasi_upgrade_ram && (
          <div>
            <p className="text-xs font-medium text-[var(--muted)]">Catatan pelapor</p>
            <p className="mt-0.5 text-sm font-medium">Minta dicek apakah RAM perlu ditambah</p>
          </div>
        )}
        {ticket.approval_status && ticket.approval_status !== "tidak_perlu" && (
          <div className="sm:col-span-2">
            <p className="text-xs font-medium text-[var(--muted)]">
              Status Persetujuan GA
            </p>
            <p className="mt-0.5 text-sm font-semibold capitalize">
              {ticket.approval_status}
              {ticket.barang_nama ? `: ${ticket.barang_nama}` : ""}
            </p>
            {!isStaff && ticket.barang_alasan && (
              <p className="mt-0.5 text-xs text-[var(--secondary)]">
                Hasil cek IT: {ticket.barang_alasan}
              </p>
            )}
            {ticket.approval_catatan && (
              <p className="mt-0.5 text-xs text-[var(--secondary)]">
                Catatan: {ticket.approval_catatan}
              </p>
            )}
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
        <h2 className="mb-2 text-sm font-semibold text-[var(--foreground)]">
          Deskripsi Masalah
        </h2>
        <p className="whitespace-pre-wrap text-sm text-[var(--secondary)]">
          {ticket.deskripsi}
        </p>
      </section>

      {isApprover && ticket.approval_status === "menunggu" && (
        <ApprovalActions ticketId={ticket.id} />
      )}

      {ticket.status === "menunggu_pengadaan" && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 shadow-xs">
          <p className="font-semibold">
            Menunggu pengadaan barang
          </p>
          <p className="mt-1 text-xs">
            IT sudah memeriksa dan butuh{" "}
            {ticket.barang_nama ?? stockItem?.nama ?? "barang pengganti"}, yang
            belum tersedia. Estimasi pengadaan:{" "}
            <strong>
              {formatProcurementEstimate(ticket.estimasi_pengadaan) ??
                "Awal bulan depan"}
            </strong>
            . SLA dijeda selama menunggu pengadaan GA/Admin.
          </p>
        </section>
      )}

      {isStaff && !["selesai", "ditutup"].includes(status) && (
        <Suspense
          fallback={
            <div className="h-20 animate-pulse rounded-xl border bg-[var(--surface)]" />
          }
        >
          <TicketBarangPanel
            ticket={ticket}
            saranKode={category?.stock_kode ?? null}
            bolehMengatur={
              Boolean(ticket.it_id) &&
              (role === "admin" || ticket.it_id === profile.id)
            }
          />
        </Suspense>
      )}

      {(ticket.poin_kesulitan != null || ticket.catatan_solusi) && (
        <section className="space-y-2 rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-[var(--foreground)]">
            Penyelesaian
          </h2>
          {ticket.poin_kesulitan != null && (
            <p className="text-sm text-[var(--secondary)]">
              Poin kesulitan: <strong className="tabular-nums">{ticket.poin_kesulitan} dari 5</strong>
            </p>
          )}
          {ticket.catatan_solusi && (
            <div className="rounded-lg border bg-[var(--surface-muted)] p-3.5">
              <MarkdownSteps content={ticket.catatan_solusi} />
            </div>
          )}
          {isStaff && ticket.catatan_solusi && (
            <PromoteWikiButton
              ticketId={ticket.id}
              categoryId={ticket.category_id}
              grup={category?.grup ?? "Lainnya"}
              defaultTitle={`SOP: ${category?.nama ?? ticket.nomor_tiket}`}
              masalah={ticket.deskripsi}
              solusi={ticket.catatan_solusi}
            />
          )}
        </section>
      )}

      <Suspense
        fallback={
          <div className="h-20 animate-pulse rounded-xl border bg-[var(--surface)]" />
        }
      >
        <TicketAttachmentsPanel ticketId={ticket.id} />
      </Suspense>

      <section className="space-y-2 rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
        <h2 className="mb-3 text-sm font-semibold text-[var(--foreground)]">SLA</h2>
        <p className="text-xs text-[var(--muted)]">
          Batas respons: {formatDate(ticket.sla_respon_batas)}
        </p>
        <SlaTimer
          label="SLA Respons"
          mulai={ticket.dibuat_pada}
          batas={ticket.sla_respon_batas}
          berhenti={[
            "diproses",
            "selesai",
            "ditutup",
            "menunggu_user",
            "menunggu_pengadaan",
            "dijadwalkan_kunjungan",
          ].includes(status)}
        />
        <p className="pt-2 text-xs text-[var(--muted)]">
          Batas resolusi: {formatDate(ticket.sla_resolusi_batas)}
        </p>
        <SlaTimer
          label="SLA Resolusi"
          mulai={ticket.diproses_pada ?? ticket.dibuat_pada}
          batas={ticket.sla_resolusi_batas}
          berhenti={[
            "selesai",
            "ditutup",
            "menunggu_user",
            "menunggu_pengadaan",
            "dijadwalkan_kunjungan",
          ].includes(status)}
        />
        {ticket.sla_paused_at && (
          <p className="text-xs text-amber-700">
            Timer SLA dijeda sejak {formatDate(ticket.sla_paused_at)}
          </p>
        )}
      </section>

      {mayViewRemoteIds && (
        <Suspense
          fallback={
            <div className="h-24 animate-pulse rounded-xl border bg-[var(--surface)]" />
          }
        >
          <TicketRemotePanel ticketId={ticket.id} />
        </Suspense>
      )}

      {canMerge && (role === "it" || role === "admin") && (
        <Suspense fallback={null}>
          <TicketInsidenPanel ticketId={ticket.id} />
        </Suspense>
      )}

      {canMerge && (
        <Suspense fallback={null}>
          <TicketMergePanel
            ticketId={ticket.id}
            categoryId={ticket.category_id}
            seedEntries={seedEntries}
          />
        </Suspense>
      )}

      {(isStaff || isCreator) && (
        <section className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
          <h2 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
            Aksi Tiket
          </h2>
          {isStaff && ticket.it_id && (
            <p className="mb-3 text-sm text-[var(--secondary)]">
              Ditangani oleh: <strong>{seedNames.get(ticket.it_id) ?? "IT"}</strong>
            </p>
          )}
          {isStaff && (
            <TicketActions
              ticketId={ticket.id}
              status={status}
              assigneeId={ticket.it_id}
              userId={profile.id}
              role={role}
              cannedResponses={wikiTemplates}
            />
          )}
          {isStaff &&
            ticket.it_id &&
            status !== "selesai" &&
            status !== "ditutup" &&
            (role === "admin" || ticket.it_id === profile.id) && (
              <HandoverForm
                ticketId={ticket.id}
                staff={itStaff.filter((person) => person.id !== ticket.it_id)}
              />
            )}
          {isCreator && status === "baru" && !ticket.it_id && (
            <CreatorTicketActions ticketId={ticket.id} mode="batal" />
          )}
          {isCreator && status === "selesai" && (
            <>
              <UserRatingForm ticketId={ticket.id} />
              <CreatorTicketActions ticketId={ticket.id} mode="buka_ulang" />
            </>
          )}
          {status === "ditutup" && ticket.rating != null && (
            <p className="inline-block rounded-lg border bg-[var(--surface-muted)] p-3 text-sm">
              Rating pembuat:{" "}
              <span
                aria-label={`${ticket.rating} dari 5 bintang`}
                className="text-lg text-amber-700"
              >
                {"★".repeat(ticket.rating)}
              </span>
            </p>
          )}
          {isCreator && status === "ditutup" && ticket.rating == null && (
            <p className="text-sm text-[var(--muted)]">Tiket sudah ditutup.</p>
          )}
        </section>
      )}

      <Suspense
        fallback={
          <div className="h-32 animate-pulse rounded-xl border bg-[var(--surface)]" />
        }
      >
        <TicketThreadPanel
          ticketId={ticket.id}
          status={status}
          isStaff={isStaff}
          isCreator={isCreator}
          canUpdateRemote={ticket.penanganan === "remote" || Boolean(ticket.nomor_aset)}
        />
      </Suspense>

      <Suspense fallback={<EventsSkeleton />}>
        <TicketEventsPanel ticketId={ticket.id} seedEntries={seedEntries} />
      </Suspense>
    </>
  );
}

export default function TicketDetailPage({
  params,
}: PageProps<"/tiket/[id]">) {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <Suspense fallback={<TicketDetailSkeleton />}>
        <TicketDetailCore params={params} />
      </Suspense>
    </div>
  );
}
