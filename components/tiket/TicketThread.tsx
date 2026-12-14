"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import ImageDropzone from "@/components/ui/ImageDropzone";
import { useToast } from "@/components/ui/ToastProvider";
import { createClient } from "@/lib/supabase/client";

export type TicketCommentItem = {
  id: string;
  ticket_id: string;
  aktor_id: string | null;
  penulis_nama: string;
  penulis_peran: string;
  is_internal: boolean;
  isi: string;
  dibuat_pada: string;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function roleLabel(role: string) {
  switch (role) {
    case "it":
      return "Staf IT";
    case "admin":
      return "Admin";
    case "ga":
      return "GA";
    case "pelapor":
      return "Pelapor Publik";
    default:
      return "Pembuat Tiket";
  }
}

export default function TicketThread({
  ticketId,
  initialComments,
  status,
  isStaff,
  isCreator,
  canUpdateRemote = false,
}: {
  ticketId: string;
  initialComments: TicketCommentItem[];
  status: string;
  isStaff: boolean;
  isCreator: boolean;
  canUpdateRemote?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [isi, setIsi] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [isInternal, setIsInternal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showRemoteForm, setShowRemoteForm] = useState(false);
  const [remoteApp, setRemoteApp] = useState<"anydesk" | "uv">("anydesk");
  const [remoteId, setRemoteId] = useState("");
  const [remotePassword, setRemotePassword] = useState("");
  const [remoteBusy, setRemoteBusy] = useState(false);

  useEffect(() => {
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null =
      null;
    try {
      const supabase = createClient();
      channel = supabase
        .channel(`ticket-thread-${ticketId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "ticket_comments",
            filter: `ticket_id=eq.${ticketId}`,
          },
          () => {
            router.refresh();
          },
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "tickets",
            filter: `id=eq.${ticketId}`,
          },
          () => {
            router.refresh();
          },
        )
        .subscribe();
    } catch {
      // Realtime optional fallback
    }

    return () => {
      if (channel) {
        try {
          const supabase = createClient();
          void supabase.removeChannel(channel);
        } catch {
          // Ignore cleanup error
        }
      }
    };
  }, [ticketId, router]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = isi.trim();
    if (!trimmed && !attachment) return;
    setBusy(true);
    setError(null);

    try {
      const endpoint = `/api/tiket/${encodeURIComponent(ticketId)}/comments`;
      let res: Response;
      if (attachment) {
        const formData = new FormData();
        formData.set("isi", trimmed);
        formData.set("isInternal", String(isStaff && isInternal));
        formData.set("file", attachment);
        res = await fetch(endpoint, {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            isi: trimmed,
            isInternal: isStaff && isInternal,
          }),
        });
      }
      const data = (await res.json()) as {
        error?: string;
        resumedToDiproses?: boolean;
        attachmentUploaded?: boolean;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal mengirim komentar.");
      }

      setIsi("");
      setAttachment(null);
      toast(
        data.resumedToDiproses
          ? "Balasan terkirim. Status tiket otomatis dilanjutkan ke Diproses."
          : isStaff && isInternal
            ? "Catatan internal IT ditambahkan."
            : data.attachmentUploaded
              ? "Balasan dan lampiran gambar berhasil dikirim."
              : "Balasan berhasil dikirim.",
        "success",
      );
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal mengirim komentar.";
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoteUpdate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!remotePassword.trim()) return;
    setRemoteBusy(true);
    try {
      const body =
        remoteApp === "anydesk"
          ? { ticketId, anydeskId: remoteId.trim(), anydeskPassword: remotePassword.trim() }
          : { ticketId, uvId: remoteId.trim(), uvPassword: remotePassword.trim() };
      const res = await fetch("/api/tiket/remote-credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        error?: string;
        resumedToDiproses?: boolean;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal memperbarui kredensial remote.");
      }
      setRemotePassword("");
      setShowRemoteForm(false);
      toast(
        data.resumedToDiproses
          ? "Password remote diperbarui. Tiket dilanjutkan ke Diproses."
          : "Kredensial remote berhasil disimpan.",
        "success",
      );
      router.refresh();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Gagal memperbarui kredensial.",
        "error",
      );
    } finally {
      setRemoteBusy(false);
    }
  }

  const canReply = status !== "ditutup";

  return (
    <section className="space-y-4 rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[var(--foreground)]">
            Diskusi &amp; Catatan Tiket ({initialComments.length})
          </h2>
          <p className="text-xs text-[var(--muted)]">
            {isStaff
              ? "Pilih Balasan Publik agar terlihat pelapor, atau Catatan Internal untuk tim IT."
              : "Gunakan kolom ini untuk berdiskusi atau menanggapi permintaan tim IT."}
          </p>
        </div>
      </div>

      {isCreator && status === "menunggu_user" && (
        <div
          role="status"
          className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950"
        >
          <p className="font-semibold">Tim IT sedang menunggu respons Anda</p>
          <p className="mt-0.5 text-xs">
            Mengirim balasan atau memperbarui password remote di bawah otomatis
            melanjutkan status tiket kembali ke Diproses.
          </p>
        </div>
      )}

      {initialComments.length === 0 ? (
        <p className="rounded-lg border border-dashed bg-[var(--surface-muted)] px-4 py-3 text-xs text-[var(--muted)]">
          Belum ada komentar atau catatan pada tiket ini.
        </p>
      ) : (
        <ul className="space-y-3">
          {initialComments.map((item) => (
            <li
              key={item.id}
              className={`rounded-xl border p-3.5 text-sm ${
                item.is_internal
                  ? "border-amber-300 bg-amber-50"
                  : "bg-[var(--surface-muted)]"
              }`}
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-[var(--foreground)]">
                    {item.penulis_nama}
                  </strong>
                  <span className="rounded border bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--secondary)]">
                    {roleLabel(item.penulis_peran)}
                  </span>
                  {item.is_internal && (
                    <span className="rounded border border-amber-400 bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                      Catatan Internal IT
                    </span>
                  )}
                </div>
                <span className="tabular-nums text-[11px] text-[var(--muted)]">
                  {formatDate(item.dibuat_pada)}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-sm text-[var(--foreground)]">
                {item.isi}
              </p>
            </li>
          ))}
        </ul>
      )}

      {canReply && (
        <form onSubmit={handleSubmit} className="space-y-3 border-t pt-4">
          {isStaff && (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Tipe komentar">
              <button
                type="button"
                onClick={() => setIsInternal(false)}
                aria-pressed={!isInternal}
                className={`min-h-8 rounded-lg border px-3 py-1 text-xs font-medium ${
                  !isInternal
                    ? "border-blue-600 bg-blue-50 text-blue-800"
                    : "bg-[var(--surface)] text-[var(--secondary)] hover:bg-[var(--surface-muted)]"
                }`}
              >
                Balasan Publik (Terlihat Pelapor)
              </button>
              <button
                type="button"
                onClick={() => setIsInternal(true)}
                aria-pressed={isInternal}
                className={`min-h-8 rounded-lg border px-3 py-1 text-xs font-medium ${
                  isInternal
                    ? "border-amber-500 bg-amber-100 text-amber-950"
                    : "bg-[var(--surface)] text-[var(--secondary)] hover:bg-[var(--surface-muted)]"
                }`}
              >
                Catatan Internal IT
              </button>
            </div>
          )}

          <div>
            <label htmlFor="ticket-reply-input" className="sr-only">
              Tulis komentar atau balasan
            </label>
            <textarea
              id="ticket-reply-input"
              rows={3}
              required={!attachment}
              maxLength={5000}
              disabled={busy}
              value={isi}
              onChange={(e) => setIsi(e.target.value)}
              placeholder={
                isStaff && isInternal
                  ? "Tulis catatan teknis internal untuk tim IT"
                  : "Tulis balasan atau pembaruan progres untuk tiket ini"
              }
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
          </div>

          <ImageDropzone
            id="ticket-thread-attachment"
            label="Lampiran Gambar (opsional, maks. 5 MB)"
            helperText="Klik, seret file, atau tekan Ctrl+V untuk melampirkan tangkapan layar pada balasan."
            files={attachment ? [attachment] : []}
            onChange={(nextFiles) => setAttachment(nextFiles[0] ?? null)}
            maxFiles={1}
            maxSizeMB={5}
            disabled={busy}
          />

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            {isCreator && canUpdateRemote && (
              <button
                type="button"
                onClick={() => setShowRemoteForm((v) => !v)}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                {showRemoteForm
                  ? "Tutup form password remote"
                  : "Perbarui Password AnyDesk / UV"}
              </button>
            )}
            <button
              type="submit"
              disabled={busy || (!isi.trim() && !attachment)}
              className="ml-auto min-h-9 rounded-lg bg-[#1d4ed8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
            >
              {busy
                ? "Mengirim"
                : isStaff && isInternal
                  ? "Simpan Catatan Internal"
                  : "Kirim Balasan"}
            </button>
          </div>
        </form>
      )}

      {isCreator && canUpdateRemote && showRemoteForm && canReply && (
        <form
          onSubmit={handleRemoteUpdate}
          className="space-y-3 rounded-xl border bg-[var(--surface-muted)] p-4"
        >
          <p className="text-xs font-semibold text-[var(--foreground)]">
            Kirim Password Remote Terbaru
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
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
              placeholder="ID Remote (opsional jika tetap)"
              className="rounded-lg border px-3 py-1.5 text-sm"
            />
            <input
              type="password"
              required
              value={remotePassword}
              onChange={(e) => setRemotePassword(e.target.value)}
              placeholder="Password sementara baru"
              autoComplete="new-password"
              className="rounded-lg border px-3 py-1.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={remoteBusy}
              className="min-h-8 rounded-lg bg-[#1d4ed8] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
            >
              {remoteBusy ? "Menyimpan" : "Simpan Password Remote"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
