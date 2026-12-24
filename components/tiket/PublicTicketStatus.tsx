"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import AttachmentGallery from "@/components/tiket/AttachmentGallery";
import { StatusBadge } from "@/components/tiket/StatusBadge";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ImageDropzone from "@/components/ui/ImageDropzone";
import MarkdownSteps from "@/components/ui/MarkdownSteps";
import { useToast } from "@/components/ui/ToastProvider";
import { formatAntriMulai, isMenungguJamKerja } from "@/lib/antrian-jam-kerja";
import { saveRecentTicket } from "@/lib/recent-tickets";
import { prioritasLabelAwam, type Prioritas } from "@/lib/prioritas";
import { formatProcurementEstimate } from "@/lib/stok";
import { ticketStatusLabels } from "@/lib/tiket-status";

type TicketStatusData = {
  nomor_tiket: string;
  status: string;
  prioritas: string;
  prioritas_awal?: string | null;
  aging_level?: number;
  approval_status?: string;
  estimasi_pengadaan?: string | null;
  stock_kode?: string | null;
  kunjungan_pada?: string | null;
  antri_mulai?: string | null;
  deskripsi: string;
  penanganan: string;
  dibuat_pada: string;
  selesai_pada: string | null;
  poin_kesulitan: number | null;
  catatan_solusi: string | null;
  rating: number | null;
  kategori: string | null;
  site: string | null;
  it: string | null;
};

type PublicComment = {
  id: string;
  penulis_nama: string;
  penulis_peran: string;
  isi: string;
  dibuat_pada: string;
};

export type TicketDetail = {
  tiket: TicketStatusData;
  events: Array<{
    jenis: string;
    dari: string | null;
    ke: string | null;
    waktu: string;
    aktor: string;
  }>;
  comments?: PublicComment[];
  attachments: Array<{ id: string; url: string | null; error: string | null }>;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function describeEvent(event: TicketDetail["events"][number]) {
  if (event.jenis === "status") {
    const from =
      event.dari && event.dari in ticketStatusLabels
        ? ticketStatusLabels[event.dari as keyof typeof ticketStatusLabels]
        : event.dari ?? "-";
    const to =
      event.ke && event.ke in ticketStatusLabels
        ? ticketStatusLabels[event.ke as keyof typeof ticketStatusLabels]
        : event.ke ?? "-";
    return `Status berubah: ${from} ke ${to}`;
  }
  if (event.jenis === "assign") return "Tiket ditugaskan ke IT";
  if (event.jenis === "komentar") return "Komentar ditambahkan";
  if (event.jenis === "aging") return `Prioritas naik otomatis (${event.dari} ke ${event.ke})`;
  if (event.jenis === "merge") return `Digabungkan ke tiket induk ${event.ke}`;
  if (event.jenis === "approval") return `Status persetujuan: ${event.ke}`;
  if (event.jenis === "barang") {
    return event.ke === "dibatalkan"
      ? "Permintaan barang dibatalkan, IT memakai solusi lain"
      : `Hasil cek IT: butuh ${event.ke}`;
  }
  return "Pembaruan tiket";
}

const approvalLabels: Record<string, string> = {
  menunggu: "Menunggu persetujuan GA",
  disetujui: "Sudah disetujui GA",
  ditolak: "Tidak disetujui GA",
};

function authorRoleLabel(role: string) {
  switch (role) {
    case "it":
      return "Staf IT";
    case "admin":
      return "Admin";
    case "ga":
      return "GA";
    default:
      return "Pelapor";
  }
}

export default function PublicTicketStatus({
  token,
  initialDetail,
  initialError,
  justCreated = false,
}: {
  token: string;
  initialDetail?: TicketDetail | null;
  initialError?: string | null;
  justCreated?: boolean;
}) {
  const { toast } = useToast();
  const [detail, setDetail] = useState<TicketDetail | null>(initialDetail ?? null);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [rating, setRating] = useState(0);
  const [confirmRatingOpen, setConfirmRatingOpen] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [ratingPending, setRatingPending] = useState(false);

  const [replyText, setReplyText] = useState("");
  const [replyFile, setReplyFile] = useState<File | null>(null);
  const [showRemoteForm, setShowRemoteForm] = useState(false);
  const [remoteApp, setRemoteApp] = useState<"anydesk" | "uv">("anydesk");
  const [remoteId, setRemoteId] = useState("");
  const [remotePassword, setRemotePassword] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fitur browser hanya bisa dicek di klien
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    if (justCreated) {
      // Hapus penanda ?baru=1 supaya tautan yang disalin dari address bar
      // tidak memunculkan pesan "berhasil" lagi.
      window.history.replaceState(null, "", `/status/${encodeURIComponent(token)}`);
    }
  }, [justCreated, token]);

  useEffect(() => {
    if (!detail?.tiket) return;
    saveRecentTicket({
      token,
      nomorTiket: detail.tiket.nomor_tiket,
      kategori: detail.tiket.kategori ?? "Tiket Layanan",
      createdAt: detail.tiket.dibuat_pada,
    });
  }, [detail, token]);

  useEffect(() => {
    if (initialDetail !== undefined || initialError !== undefined) return;

    const controller = new AbortController();

    async function loadTicket() {
      try {
        const response = await fetch(
          `/api/tiket/publik/${encodeURIComponent(token)}`,
          { cache: "no-store", signal: controller.signal },
        );
        const result = (await response.json()) as TicketDetail & {
          error?: string;
        };
        if (!response.ok) {
          setError(result.error ?? "Gagal memuat tiket.");
          return;
        }
        setDetail(result);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Tidak dapat menghubungi layanan tiket.",
        );
      }
    }

    void loadTicket();
    return () => controller.abort();
  }, [token, initialDetail, initialError]);

  async function refreshTicket() {
    const response = await fetch(
      `/api/tiket/publik/${encodeURIComponent(token)}`,
      { cache: "no-store" },
    );
    const result = (await response.json()) as TicketDetail & { error?: string };
    if (!response.ok) {
      throw new Error(result.error ?? "Gagal memuat status tiket.");
    }
    setDetail(result);
  }

  function trackingUrl() {
    return `${window.location.origin}/status/${encodeURIComponent(token)}`;
  }

  async function copyTrackingLink() {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(trackingUrl());
      toast("Tautan sudah disalin. Tempel di chat DingTalk Anda sendiri supaya tidak hilang.", "success");
    } catch {
      toast("Gagal menyalin tautan. Coba tekan lama alamat halaman di atas lalu salin.", "error");
    }
  }

  async function shareTrackingLink(nomorTiket: string) {
    try {
      await navigator.share({
        title: `Tiket IT ${nomorTiket}`,
        text: `Tautan untuk cek perkembangan tiket IT ${nomorTiket}:`,
        url: trackingUrl(),
      });
    } catch {
      // Pengguna menutup menu bagikan; tidak perlu pesan.
    }
  }

  async function executeRatingSubmit() {
    setConfirmRatingOpen(false);
    setRatingError(null);
    setRatingPending(true);

    try {
      const response = await fetch(
        `/api/tiket/publik/${encodeURIComponent(token)}/rating`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rating }),
        },
      );
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error ?? "Gagal mengirim rating.");
      }
      toast("Tiket ditutup. Terima kasih atas rating Anda.", "success");
      await refreshTicket();
    } catch (submitError) {
      const msg =
        submitError instanceof Error
          ? submitError.message
          : "Gagal mengirim rating.";
      setRatingError(msg);
      toast(msg, "error");
    } finally {
      setRatingPending(false);
    }
  }

  async function submitReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReplyError(null);
    setReplyBusy(true);

    try {
      const endpoint = `/api/tiket/publik/${encodeURIComponent(token)}/reply`;
      let response: Response;
      if (replyFile) {
        const formData = new FormData();
        formData.set("isi", replyText.trim());
        formData.set("file", replyFile);
        if (showRemoteForm && remotePassword.trim()) {
          formData.set("remoteApp", remoteApp);
          formData.set("remoteId", remoteId.trim());
          formData.set("remotePassword", remotePassword.trim());
        }
        response = await fetch(endpoint, {
          method: "POST",
          body: formData,
        });
      } else {
        const bodyPayload: {
          isi: string;
          remoteApp?: "anydesk" | "uv";
          remoteId?: string;
          remotePassword?: string;
        } = { isi: replyText.trim() };

        if (showRemoteForm && remotePassword.trim()) {
          bodyPayload.remoteApp = remoteApp;
          bodyPayload.remoteId = remoteId.trim();
          bodyPayload.remotePassword = remotePassword.trim();
        }

        response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(bodyPayload),
        });
      }
      const result = (await response.json()) as {
        error?: string;
        resumedToDiproses?: boolean;
        attachmentUploaded?: boolean;
      };
      if (!response.ok) {
        throw new Error(result.error ?? "Gagal mengirim balasan.");
      }
      setReplyText("");
      setReplyFile(null);
      setRemotePassword("");
      setShowRemoteForm(false);
      toast(
        result.resumedToDiproses
          ? "Balasan terkirim. Status tiket otomatis dilanjutkan ke Diproses."
          : result.attachmentUploaded
            ? "Balasan dan lampiran gambar berhasil dikirim ke tim IT."
            : "Balasan berhasil dikirim ke tim IT.",
        "success",
      );
      await refreshTicket();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mengirim balasan.";
      setReplyError(msg);
      toast(msg, "error");
    } finally {
      setReplyBusy(false);
    }
  }

  if (error) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <div className="rounded-xl border bg-[var(--surface)] p-6 shadow-xs">
          <p role="alert" className="text-sm font-medium text-red-700">
            {error}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/lapor"
              className="inline-flex min-h-9 items-center rounded-lg bg-[#1d4ed8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af]"
            >
              Buat tiket baru
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-9 items-center rounded-lg border bg-[var(--surface)] px-4 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (!detail) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <p role="status" className="text-sm text-[var(--secondary)]">
          Memuat status tiket
        </p>
      </main>
    );
  }

  const { tiket } = detail;
  const comments = detail.comments ?? [];
  const canReply = tiket.status !== "selesai" && tiket.status !== "ditutup";

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6">
      <ConfirmDialog
        open={confirmRatingOpen}
        title="Tutup tiket ini?"
        message={`Anda memberi nilai ${rating} dari 5 bintang. Setelah ditutup, tiket ini tidak bisa dibuka lagi. Kalau masalahnya muncul lagi nanti, buat tiket baru.`}
        confirmLabel="Ya, tutup tiket"
        busy={ratingPending}
        onConfirm={() => void executeRatingSubmit()}
        onCancel={() => setConfirmRatingOpen(false)}
      />

      {justCreated && (
        <section
          role="status"
          className="space-y-3 rounded-xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-950 shadow-xs"
        >
          <div>
            <p className="text-lg font-bold">Tiket berhasil dikirim</p>
            <p className="mt-1 text-sm">
              Nomor tiket Anda:{" "}
              <strong className="font-mono tabular-nums">{tiket.nomor_tiket}</strong>.
              Tim IT sudah menerima laporan Anda.
            </p>
          </div>
          <p className="text-sm">
            <strong>Penting:</strong> halaman ini adalah tempat melihat
            perkembangan tiket dan membalas pesan tim IT. Simpan tautannya,
            misalnya kirim ke chat DingTalk Anda sendiri. Di HP atau komputer
            ini, tiket juga muncul di bagian &quot;Cek Status Tiket&quot; di
            halaman depan.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copyTrackingLink()}
              className="min-h-11 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Salin tautan
            </button>
            {canShare && (
              <button
                type="button"
                onClick={() => void shareTrackingLink(tiket.nomor_tiket)}
                className="min-h-11 rounded-lg border border-emerald-700 bg-[var(--surface)] px-4 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                Bagikan ke DingTalk / aplikasi lain
              </button>
            )}
          </div>
        </section>
      )}
      <div className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-sm font-semibold tabular-nums text-[var(--foreground)]">
              {tiket.nomor_tiket}
            </h1>
            <StatusBadge status={tiket.status} />
            {tiket.prioritas in prioritasLabelAwam && (
              <span className="text-xs text-[var(--secondary)]">
                Urgensi: {prioritasLabelAwam[tiket.prioritas as Prioritas]}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void copyTrackingLink()}
              className="inline-flex min-h-8 items-center rounded-lg border bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
            >
              Salin tautan halaman ini
            </button>
            <Link
              href="/lapor"
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Buat tiket baru
            </Link>
          </div>
        </div>
        <h2 className="mt-3 text-xl font-bold text-[var(--foreground)]">
          {tiket.kategori ?? "Tiket Layanan"}
        </h2>
      </div>

      {tiket.status === "menunggu_user" && (
        <section
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 shadow-xs"
        >
          <p className="font-semibold">
            Tim IT sedang menunggu respons Anda
          </p>
          <p className="mt-0.5 text-xs">
            Baca pesan terbaru dari tim IT di bagian &quot;Pesan dengan Tim
            IT&quot; di bawah, lalu kirim balasan. Tiket otomatis dilanjutkan
            setelah Anda membalas.
          </p>
        </section>
      )}

      <section className="grid gap-4 rounded-xl border bg-[var(--surface)] p-5 shadow-xs sm:grid-cols-2">
        <div>
          <p className="text-xs font-medium text-[var(--muted)]">Lokasi kantor</p>
          <p className="mt-0.5 text-sm font-medium text-[var(--foreground)]">
            {tiket.site ?? "-"}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[var(--muted)]">Cara penanganan</p>
          <p className="mt-0.5 text-sm font-medium text-[var(--foreground)]">
            {tiket.penanganan === "remote"
              ? "Dibantu dari jarak jauh"
              : "Teknisi datang ke meja"}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[var(--muted)]">Waktu melapor</p>
          <p className="mt-0.5 text-sm font-medium tabular-nums text-[var(--foreground)]">
            {formatDate(tiket.dibuat_pada)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[var(--muted)]">Petugas IT yang menangani</p>
          <p className="mt-0.5 text-sm font-medium text-[var(--foreground)]">
            {tiket.it ?? "Belum dipilih, sedang dalam antrean"}
          </p>
        </div>
        {tiket.kunjungan_pada && (
          <p className="sm:col-span-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-800">
            Teknisi dijadwalkan datang:{" "}
            {new Date(`${tiket.kunjungan_pada}T00:00:00.000Z`).toLocaleDateString(
              "id-ID",
              { weekday: "long", dateStyle: "long", timeZone: "UTC" },
            )}
          </p>
        )}
        {tiket.approval_status && tiket.approval_status !== "tidak_perlu" && (
          <p className="sm:col-span-2 text-sm text-[var(--secondary)]">
            Persetujuan:{" "}
            <strong className="text-[var(--foreground)]">
              {approvalLabels[tiket.approval_status] ?? tiket.approval_status}
            </strong>
          </p>
        )}
        {tiket.status === "baru" &&
          tiket.antri_mulai &&
          isMenungguJamKerja(tiket.antri_mulai) && (
            <div className="sm:col-span-2 rounded-lg border border-sky-300 bg-sky-50 p-3.5 text-sm text-sky-950">
              <p className="font-semibold">Dicek tim IT di jam kerja berikutnya</p>
              <p className="mt-0.5 text-xs">
                Laporan Anda butuh pengecekan perangkat langsung dan masuk di
                luar jam kerja (08.00-17.00 WIB). Tim IT akan mulai menanganinya{" "}
                <strong>{formatAntriMulai(tiket.antri_mulai)}</strong>.
              </p>
            </div>
          )}
        {tiket.status === "menunggu_pengadaan" && (
          <div className="sm:col-span-2 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
            <p className="font-semibold">
              Menunggu barang pengganti dibeli
            </p>
            <p className="mt-0.5 text-xs">
              Tim IT sudah memeriksa dan perlu barang yang belum tersedia. Perkiraan barang tersedia:{" "}
              <strong>
                {formatProcurementEstimate(tiket.estimasi_pengadaan) ??
                  "Awal bulan depan"}
              </strong>
              .
            </p>
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
        <h2 className="mb-2 text-sm font-semibold text-[var(--foreground)]">
          Masalah yang dilaporkan
        </h2>
        <p className="whitespace-pre-wrap text-sm text-[var(--secondary)]">
          {tiket.deskripsi}
        </p>
      </section>

      {tiket.catatan_solusi && (
        <section className="space-y-3 rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-[var(--foreground)]">
            Yang dikerjakan tim IT
          </h2>
          <div className="rounded-lg border bg-[var(--surface-muted)] p-3.5">
            <MarkdownSteps content={tiket.catatan_solusi} />
          </div>
        </section>
      )}

      <section className="space-y-4 rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-[var(--foreground)]">
          Pesan dengan Tim IT ({comments.length})
        </h2>

        {comments.length === 0 ? (
          <p className="rounded-lg border border-dashed bg-[var(--surface-muted)] px-4 py-3 text-xs text-[var(--muted)]">
            Belum ada pesan. Kalau tim IT perlu bertanya, pesannya muncul di sini.
          </p>
        ) : (
          <ul className="space-y-3">
            {comments.map((c) => (
              <li
                key={c.id}
                className="rounded-xl border bg-[var(--surface-muted)] p-3.5 text-sm"
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <strong className="text-[var(--foreground)]">
                      {c.penulis_nama}
                    </strong>
                    <span className="rounded border bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--secondary)]">
                      {authorRoleLabel(c.penulis_peran)}
                    </span>
                  </div>
                  <span className="tabular-nums text-[11px] text-[var(--muted)]">
                    {formatDate(c.dibuat_pada)}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-sm text-[var(--foreground)]">
                  {c.isi}
                </p>
              </li>
            ))}
          </ul>
        )}

        {canReply && (
          <form onSubmit={submitReply} className="space-y-3 border-t pt-4">
            <div>
              <label htmlFor="public-reply-input" className="mb-1 block text-xs font-medium text-[var(--secondary)]">
                Tulis pesan atau info tambahan untuk tim IT
              </label>
              <textarea
                id="public-reply-input"
                rows={3}
                maxLength={5000}
                disabled={replyBusy}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Tulis informasi tambahan atau konfirmasi kesiapan perangkat Anda"
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>

            <ImageDropzone
              id="public-reply-attachment"
              label="Lampirkan foto (opsional, maks. 5 MB)"
              helperText="Ketuk untuk memilih foto dari HP. Di komputer bisa juga seret file atau tempel screenshot (Ctrl+V)."
              files={replyFile ? [replyFile] : []}
              onChange={(nextFiles) => setReplyFile(nextFiles[0] ?? null)}
              maxFiles={1}
              maxSizeMB={5}
              disabled={replyBusy}
            />

            {showRemoteForm && (
              <div className="space-y-2.5 rounded-xl border bg-[var(--surface-muted)] p-3.5">
                <p className="text-xs font-semibold text-[var(--foreground)]">
                  Perbarui Password AnyDesk / UltraViewer (opsional)
                </p>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <select
                    aria-label="Aplikasi remote"
                    value={remoteApp}
                    onChange={(e) => setRemoteApp(e.target.value as "anydesk" | "uv")}
                    className="rounded-lg border px-3 py-1.5 text-sm"
                  >
                    <option value="anydesk">AnyDesk</option>
                    <option value="uv">UltraViewer (UV)</option>
                  </select>
                  <input
                    type="text"
                    value={remoteId}
                    onChange={(e) => setRemoteId(e.target.value)}
                    placeholder="ID Remote (opsional)"
                    className="rounded-lg border px-3 py-1.5 text-sm"
                  />
                  <input
                    type="password"
                    value={remotePassword}
                    onChange={(e) => setRemotePassword(e.target.value)}
                    placeholder="Password baru"
                    autoComplete="new-password"
                    className="rounded-lg border px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            )}

            {replyError && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {replyError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowRemoteForm((v) => !v)}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                {showRemoteForm
                  ? "Batal kirim password AnyDesk / UltraViewer"
                  : "Kirim password AnyDesk / UltraViewer baru"}
              </button>
              <button
                type="submit"
                disabled={
                  replyBusy ||
                  (!replyText.trim() &&
                    !replyFile &&
                    !(showRemoteForm && remotePassword.trim()))
                }
                className="min-h-9 rounded-lg bg-[#1d4ed8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
              >
                {replyBusy ? "Mengirim..." : "Kirim Pesan"}
              </button>
            </div>
          </form>
        )}
      </section>

      {tiket.status === "selesai" && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setConfirmRatingOpen(true);
          }}
          className="space-y-4 rounded-xl border bg-[var(--surface)] p-5 shadow-xs"
        >
          <div>
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Tim IT menandai masalah Anda sudah beres. Sudah benar-benar beres?
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Kalau sudah, beri nilai lalu tutup tiket. Kalau belum, tulis pesan di bagian &quot;Pesan dengan Tim IT&quot; di atas.
            </p>
          </div>
          <div className="flex gap-1" role="group" aria-label={rating ? `Nilai ${rating} dari 5` : "Ketuk bintang untuk memberi nilai"}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={`${star} bintang`}
                aria-pressed={rating === star}
                disabled={ratingPending}
                onClick={() => setRating(star)}
                className={`min-h-11 min-w-11 text-3xl transition-colors disabled:opacity-50 ${
                  rating >= star
                    ? "text-amber-700"
                    : "text-slate-500 hover:text-amber-700"
                }`}
              >
                ★
              </button>
            ))}
          </div>
          {ratingError && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {ratingError}
            </p>
          )}
          <button
            type="submit"
            disabled={ratingPending || rating === 0}
            className="min-h-10 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
          >
            {ratingPending
              ? "Menutup..."
              : rating === 0
                ? "Pilih bintang dulu"
                : "Sudah beres, tutup tiket"}
          </button>
        </form>
      )}

      {tiket.status === "ditutup" && tiket.rating != null && (
        <section className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
          <p className="text-sm text-[var(--secondary)]">
            Rating Anda:{" "}
            <span
              aria-label={`${tiket.rating} dari 5 bintang`}
              className="text-lg text-amber-700"
            >
              {"★".repeat(tiket.rating)}
            </span>
          </p>
        </section>
      )}

      <AttachmentGallery
        attachments={detail.attachments.map((att) => ({
          id: att.id,
          url: att.url,
          error: att.error,
          caption: "Lampiran foto tiket",
        }))}
      />

      <section className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
        <h2 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
          Riwayat tiket
        </h2>
        {detail.events.length ? (
          <ul className="space-y-2.5 text-sm">
            {detail.events.map((event, index) => (
              <li
                key={`${event.waktu}-${index}`}
                className="flex flex-wrap gap-x-2 gap-y-0.5 border-b pb-2 last:border-b-0 last:pb-0"
              >
                <span className="tabular-nums text-xs text-[var(--muted)]">
                  {formatDate(event.waktu)}
                </span>
                <span className="text-sm text-[var(--secondary)]">
                  <strong className="text-[var(--foreground)]">
                    {event.aktor}
                  </strong>{" "}
                  · {describeEvent(event)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[var(--muted)]">Belum ada riwayat.</p>
        )}
      </section>
    </main>
  );
}
