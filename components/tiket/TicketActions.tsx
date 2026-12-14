"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  changeTicketStatus,
  claimTicket,
} from "@/app/(app)/tiket/[id]/actions";
import { useToast } from "@/components/ui/ToastProvider";
import {
  getNextTicketStatuses,
  ticketStatusLabels,
  type TicketStatus,
} from "@/lib/tiket-status";

export type CannedSolutionOption = {
  id: string;
  judul: string;
  grup: string;
  solusi: string;
};

const DEFAULT_CANNED_SOLUTIONS: CannedSolutionOption[] = [
  {
    id: "builtin-vpn",
    judul: "Template Cepat: Reset Koneksi & Konfigurasi VPN",
    grup: "Network & VPN",
    solusi:
      "1. Verifikasi koneksi internet lokal stabil.\n2. Reset adapter OpenVPN/SoftEther dan muat ulang profil VPN.\n3. Uji koneksi ke sistem internal berhasil normal.",
  },
  {
    id: "builtin-microsip",
    judul: "Template Cepat: Perbaikan MicroSIP / Genesys Audio",
    grup: "Software & Aplikasi",
    solusi:
      "1. Periksa perangkat input/output audio default Windows dan MicroSIP.\n2. Restart aplikasi softphone serta registrasi ulang akun SIP.\n3. Uji panggilan keluar/masuk berjalan normal.",
  },
  {
    id: "builtin-periferal",
    judul: "Template Cepat: Penggantian Periferal / Sparepart",
    grup: "Hardware & Periferal",
    solusi:
      "1. Uji komponen lama pada port/perangkat lain dan pastikan rusak.\n2. Ganti dengan unit baru dari stok sparepart.\n3. Verifikasi fungsi normal bersama pengguna.",
  },
];

const WAITING_USER_PRESETS = [
  "Mohon nyalakan AnyDesk / UltraViewer dan kirim password terbaru untuk sesi remote.",
  "Mohon kirimkan screenshot pesan error lengkap atau waktu kejadian terakhir.",
  "Mohon konfirmasi kapan perangkat siap dicek langsung oleh tim IT.",
];

export default function TicketActions({
  ticketId,
  status,
  assigneeId,
  userId,
  role,
  cannedResponses = [],
}: {
  ticketId: string;
  status: TicketStatus;
  assigneeId: string | null;
  userId: string;
  role: string | null;
  cannedResponses?: CannedSolutionOption[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [completionOpen, setCompletionOpen] = useState(false);
  const [waitingUserOpen, setWaitingUserOpen] = useState(false);
  const [waitingReason, setWaitingReason] = useState("");
  const [poinKesulitan, setPoinKesulitan] = useState("");
  const [catatanSolusi, setCatatanSolusi] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const isStaff = role === "it" || role === "admin";
  const canUpdate =
    role === "admin" || (role === "it" && assigneeId === userId);

  const { toast } = useToast();
  const allTemplates = [...DEFAULT_CANNED_SOLUTIONS, ...cannedResponses];

  async function runAction(action: () => Promise<{ error?: string; notice?: string }>) {
    setBusy(true);
    setError(null);
    setNotice(null);

    const result = await action();
    setError(result.error ?? null);
    setNotice(result.notice ?? null);
    if (result.error) {
      toast(result.error, "error");
    } else if (result.notice) {
      toast(result.notice, "success");
    }
    setBusy(false);
    router.refresh();
  }

  async function submitCompletion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!poinKesulitan) {
      setError("Pilih poin kesulitan.");
      return;
    }
    await runAction(() =>
      changeTicketStatus(ticketId, "selesai", {
        poinKesulitan: Number(poinKesulitan),
        catatanSolusi,
      }),
    );
  }

  async function submitWaitingUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(() =>
      changeTicketStatus(ticketId, "menunggu_user", undefined, {
        reason: waitingReason.trim(),
      }),
    );
    setWaitingUserOpen(false);
    setWaitingReason("");
  }

  return (
    <section className="space-y-3">
      {isStaff &&
        (status === "baru" || status === "menunggu_pengadaan") &&
        !assigneeId && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction(() => claimTicket(ticketId))}
            className="min-h-10 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
          >
            {busy ? "Mengambil" : "Ambil tiket"}
          </button>
        )}

      {status === "ditutup" && (
        <p className="text-sm text-[var(--muted)]">Tiket sudah ditutup.</p>
      )}

      {canUpdate && getNextTicketStatuses(status).length > 0 && (
        <div className="flex flex-wrap gap-2">
          {getNextTicketStatuses(status).map((nextStatus) => (
            <button
              key={nextStatus}
              type="button"
              disabled={busy}
              onClick={() => {
                if (nextStatus === "selesai") {
                  setError(null);
                  setWaitingUserOpen(false);
                  setCompletionOpen(true);
                  return;
                }
                if (nextStatus === "menunggu_user") {
                  setError(null);
                  setCompletionOpen(false);
                  setWaitingUserOpen(true);
                  return;
                }
                void runAction(() => changeTicketStatus(ticketId, nextStatus));
              }}
              className="min-h-9 rounded-lg border bg-[var(--surface)] px-3.5 py-1.5 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)] disabled:opacity-50"
            >
              {busy
                ? "Memproses"
                : `Ubah ke ${ticketStatusLabels[nextStatus]}`}
            </button>
          ))}
        </div>
      )}

      {canUpdate && waitingUserOpen && status === "diproses" && (
        <form
          onSubmit={submitWaitingUser}
          className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4"
        >
          <h3 className="text-sm font-semibold text-amber-950">
            Konfirmasi ke Pelapor (Status Menunggu User)
          </h3>
          <p className="text-xs text-amber-900">
            Pesan ini dicatat di thread tiket dan dikirim ke pelapor agar tahu
            tindakan apa yang diperlukan. Timer SLA akan dijeda hingga pelapor membalas.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {WAITING_USER_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setWaitingReason(preset)}
                className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-left text-xs font-medium text-amber-950 hover:bg-amber-100"
              >
                {preset}
              </button>
            ))}
          </div>
          <div>
            <label
              htmlFor="waiting-user-reason"
              className="mb-1 block text-xs font-medium text-amber-950"
            >
              Alasan / Pesan untuk Pelapor (opsional)
            </label>
            <textarea
              id="waiting-user-reason"
              rows={3}
              maxLength={1000}
              disabled={busy}
              value={waitingReason}
              onChange={(e) => setWaitingReason(e.target.value)}
              placeholder="Contoh: Mohon nyalakan AnyDesk dan kirim password baru melalui kolom diskusi."
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-9 rounded-lg bg-[#1d4ed8] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
            >
              {busy ? "Menyimpan" : "Konfirmasi Menunggu User"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setWaitingUserOpen(false);
                setWaitingReason("");
              }}
              className="min-h-9 rounded-lg border bg-[var(--surface)] px-4 py-1.5 text-sm font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {canUpdate && completionOpen && status !== "selesai" && (
        <form
          onSubmit={submitCompletion}
          className="space-y-3 rounded-xl border bg-[var(--surface-muted)] p-4"
        >
          <h3 className="text-sm font-semibold text-[var(--foreground)]">
            Catatan penyelesaian
          </h3>
          <div>
            <label
              htmlFor="canned-solution-picker"
              className="mb-1 block text-xs font-medium text-[var(--secondary)]"
            >
              Template Solusi Cepat / Wiki SOP (opsional)
            </label>
            <select
              id="canned-solution-picker"
              value={selectedTemplateId}
              disabled={busy}
              onChange={(event) => {
                const chosenId = event.target.value;
                setSelectedTemplateId(chosenId);
                const template = allTemplates.find((item) => item.id === chosenId);
                if (template) {
                  setCatatanSolusi(template.solusi);
                }
              }}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            >
              <option value="">-- Pilih template solusi atau tulis manual --</option>
              {allTemplates.map((item) => (
                <option key={item.id} value={item.id}>
                  [{item.grup}] {item.judul}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="difficulty-points"
              className="mb-1 block text-xs font-medium text-[var(--secondary)]"
            >
              Poin kesulitan (1-5)
            </label>
            <select
              id="difficulty-points"
              required
              value={poinKesulitan}
              onChange={(event) => setPoinKesulitan(event.target.value)}
              disabled={busy}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            >
              <option value="">Pilih poin</option>
              {[1, 2, 3, 4, 5].map((point) => (
                <option key={point} value={point}>
                  {point}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="solution-note"
              className="mb-1 block text-xs font-medium text-[var(--secondary)]"
            >
              Catatan solusi
            </label>
            <textarea
              id="solution-note"
              required
              minLength={5}
              maxLength={5000}
              rows={4}
              value={catatanSolusi}
              onChange={(event) => setCatatanSolusi(event.target.value)}
              disabled={busy}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-9 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
            >
              {busy ? "Menyimpan" : "Selesaikan tiket"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setCompletionOpen(false)}
              className="min-h-9 rounded-lg border bg-[var(--surface)] px-4 py-2 text-sm font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-green-700">
          {notice}
        </p>
      )}
    </section>
  );
}
