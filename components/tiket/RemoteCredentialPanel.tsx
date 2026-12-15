"use client";

import { useState } from "react";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ImageLightbox from "@/components/ui/ImageLightbox";
import { useToast } from "@/components/ui/ToastProvider";

type RevealedCred = {
  id: string;
  aplikasi: string;
  remoteId: string;
  password: string | null;
  expired: boolean;
};

type RemotePhoto = {
  id: string;
  url: string | null;
};

export default function RemoteCredentialPanel({
  ticketId,
  initialCount,
  remotePhotoCount,
}: {
  ticketId: string;
  initialCount: number;
  remotePhotoCount: number;
}) {
  const { toast } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [credentials, setCredentials] = useState<RevealedCred[] | null>(null);
  const [photos, setPhotos] = useState<RemotePhoto[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  async function handleReveal() {
    setConfirmOpen(false);
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/tiket/${encodeURIComponent(ticketId)}/remote-reveal`,
        { method: "POST", cache: "no-store" },
      );
      const data = (await response.json()) as {
        credentials?: RevealedCred[];
        remotePhotos?: RemotePhoto[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Gagal membuka kredensial remote.");
      }
      setCredentials(data.credentials ?? []);
      setPhotos(data.remotePhotos ?? []);
      toast("Kredensial remote dibuka dan dicatat pada audit akses.", "info");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Gagal membuka kredensial remote.";
      setError(message);
      toast(message, "error");
    } finally {
      setLoading(false);
    }
  }

  async function copyText(id: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      toast("Disalin ke clipboard.", "success");
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast("Gagal menyalin ke clipboard.", "error");
    }
  }

  return (
    <section className="space-y-3 rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
      <ConfirmDialog
        open={confirmOpen}
        title="Buka Kredensial Remote?"
        message="Pembukaan ID dan password AnyDesk/UltraViewer akan dicatat ke log audit keamanan untuk tiket ini."
        confirmLabel="Buka Kredensial"
        busy={loading}
        onConfirm={() => void handleReveal()}
        onCancel={() => setConfirmOpen(false)}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[var(--foreground)]">
          Kredensial Remote (AnyDesk &amp; UV)
        </h2>
        {!credentials && (initialCount > 0 || remotePhotoCount > 0) && (
          <button
            type="button"
            disabled={loading}
            onClick={() => setConfirmOpen(true)}
            className="min-h-9 rounded-lg bg-[#1d4ed8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
          >
            {loading ? "Membuka" : "Tampilkan Kredensial Remote"}
          </button>
        )}
      </div>

      {!credentials ? (
        <p className="text-sm text-[var(--muted)]">
          {initialCount === 0 && remotePhotoCount === 0
            ? "Tidak ada ID atau foto remote tersimpan."
            : `Tersimpan ${initialCount} entri kredensial dan ${remotePhotoCount} foto layar remote (tersembunyi; setiap pembukaan dicatat di riwayat tiket).`}
        </p>
      ) : (
        <div className="space-y-3">
          {credentials.length > 0 && (
            <ul className="space-y-2 text-sm">
              {credentials.map((cred) => (
                <li
                  key={cred.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-[var(--surface-muted)] p-3 font-mono"
                >
                  <div>
                    <span className="font-semibold uppercase text-[var(--foreground)]">
                      {cred.aplikasi}
                    </span>
                    : {cred.remoteId}
                    {cred.password ? (
                      <span className="ml-3 text-blue-700">
                        · Pass: {cred.password}
                      </span>
                    ) : cred.expired ? (
                      <span className="ml-3 text-xs text-[var(--muted)]">
                        (password dibersihkan/kedaluwarsa)
                      </span>
                    ) : (
                      <span className="ml-3 text-xs text-[var(--muted)]">
                        (tanpa password)
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {cred.remoteId !== "-" && (
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(`${cred.id}-id`, cred.remoteId)
                        }
                        className="rounded-lg border bg-[var(--surface)] px-2.5 py-1 font-sans text-xs font-medium hover:bg-[var(--surface-muted)]"
                      >
                        {copiedId === `${cred.id}-id` ? "Tersalin" : "Salin ID"}
                      </button>
                    )}
                    {cred.password && (
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(`${cred.id}-pw`, cred.password!)
                        }
                        className="rounded-lg border bg-[var(--surface)] px-2.5 py-1 font-sans text-xs font-medium hover:bg-[var(--surface-muted)]"
                      >
                        {copiedId === `${cred.id}-pw`
                          ? "Tersalin"
                          : "Salin Pass"}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {photos.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-[var(--secondary)]">
                Foto / Screenshot Layar Remote (otomatis terhapus saat tiket selesai):
              </p>
              <div className="grid grid-cols-2 gap-3">
                {photos.map((photo, idx) =>
                  photo.url ? (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => {
                        setLightboxIndex(idx);
                        setLightboxOpen(true);
                      }}
                      className="group relative overflow-hidden rounded-lg border bg-[var(--surface-muted)] text-left"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.url}
                        alt="Foto kredensial remote"
                        className="h-40 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                      />
                      <span className="absolute bottom-2 right-2 rounded-md border border-slate-700/40 bg-slate-900/75 px-2 py-0.5 text-[11px] font-medium text-white">
                        Perbesar
                      </span>
                    </button>
                  ) : null,
                )}
              </div>
              <ImageLightbox
                images={photos
                  .filter((p): p is { id: string; url: string } => Boolean(p.url))
                  .map((p) => ({
                    url: p.url,
                    alt: "Foto kredensial remote",
                    caption: "Screenshot layar remote (otomatis terhapus saat selesai)",
                  }))}
                initialIndex={lightboxIndex}
                open={lightboxOpen}
                onClose={() => setLightboxOpen(false)}
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setCredentials(null);
              setPhotos([]);
            }}
            className="text-xs underline"
          >
            Sembunyikan lagi
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
