"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  SELF_HELP_CHECKLIST,
  SELF_HELP_TIPS,
  isSelfHelpChecklistComplete,
} from "@/lib/cek-mandiri";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

function DialogShell({
  open,
  labelledBy,
  describedBy,
  onClose,
  children,
}: {
  open: boolean;
  labelledBy: string;
  describedBy: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      // Fokus keyboard tetap di dalam popup selama popup terbuka.
      if (e.key !== "Tab" || !panelRef.current) return;
      const items = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
    >
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className="relative z-10 max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-xl border bg-[var(--surface)] p-5 shadow-xl"
      >
        {children}
      </div>
    </div>
  );
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Tutup"
      className="-mt-1 -mr-1 inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none">
        <path
          d="M5 5l10 10M15 5L5 15"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}

/** Popup yang otomatis tampil saat halaman Lapor dibuka. */
export function SelfHelpIntroDialog({
  open,
  onClose,
  queueStatus,
}: {
  open: boolean;
  onClose: () => void;
  /** Kalimat status tim IT (aman untuk publik); disembunyikan kalau tidak ada. */
  queueStatus?: string | null;
}) {
  return (
    <DialogShell
      open={open}
      labelledBy="self-help-intro-title"
      describedBy="self-help-intro-desc"
      onClose={onClose}
    >
      <div className="flex items-start justify-between gap-3">
        <h2
          id="self-help-intro-title"
          className="text-base font-semibold text-[var(--foreground)]"
        >
          Coba atasi sendiri dulu
        </h2>
        <CloseButton onClick={onClose} />
      </div>
      {queueStatus ? (
        <p className="mt-2 rounded-lg bg-[var(--surface-muted)] px-3 py-2 text-sm font-medium text-[var(--foreground)]">
          {queueStatus}
        </p>
      ) : null}
      <p id="self-help-intro-desc" className="mt-1 text-sm text-[var(--secondary)]">
        Banyak masalah selesai dalam beberapa menit tanpa menunggu tim IT. Coba
        langkah ini sebelum membuat tiket:
      </p>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-[var(--foreground)]">
        {SELF_HELP_TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ol>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onClose}
          className="min-h-10 rounded-lg border bg-[var(--surface)] px-4 py-2 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
        >
          Lanjut isi formulir
        </button>
        <Link
          href="/panduan"
          className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1e40af]"
        >
          Buka Cara Atasi Sendiri
        </Link>
      </div>
    </DialogShell>
  );
}

/** Popup checklist yang wajib dicentang sebelum tiket benar-benar dikirim. */
export function SelfHelpConfirmDialog({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const complete = isSelfHelpChecklistComplete(checked);

  // Checklist selalu mulai kosong setiap kali popup dibuka lagi.
  function cancel() {
    setChecked({});
    onCancel();
  }

  return (
    <DialogShell
      open={open}
      labelledBy="self-help-confirm-title"
      describedBy="self-help-confirm-desc"
      onClose={cancel}
    >
      <div className="flex items-start justify-between gap-3">
        <h2
          id="self-help-confirm-title"
          className="text-base font-semibold text-[var(--foreground)]"
        >
          Sebelum tiket dikirim
        </h2>
        <CloseButton onClick={cancel} />
      </div>
      <p id="self-help-confirm-desc" className="mt-1 text-sm text-[var(--secondary)]">
        Centang semua pernyataan di bawah. Tiket baru bisa dikirim setelah semuanya
        dicentang.
      </p>
      <div className="mt-3 space-y-2">
        {SELF_HELP_CHECKLIST.map((item) => (
          <label
            key={item.id}
            htmlFor={`self-help-${item.id}`}
            className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            <input
              id={`self-help-${item.id}`}
              type="checkbox"
              checked={checked[item.id] === true}
              onChange={(e) =>
                setChecked((prev) => ({ ...prev, [item.id]: e.target.checked }))
              }
              className="mt-0.5 size-4 shrink-0"
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
      <p className="mt-3 text-xs text-[var(--muted)]">
        Belum mencoba?{" "}
        <a
          href="/panduan"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline"
        >
          Lihat Cara Atasi Sendiri
        </a>{" "}
        (terbuka di tab baru, isian form Anda tetap aman).
      </p>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={cancel}
          className="min-h-10 rounded-lg border bg-[var(--surface)] px-4 py-2 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
        >
          Kembali ke formulir
        </button>
        <button
          type="button"
          disabled={!complete}
          onClick={() => {
            if (!complete) return;
            setChecked({});
            onConfirm();
          }}
          className="min-h-10 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1e40af] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Kirim Tiket
        </button>
      </div>
    </DialogShell>
  );
}
