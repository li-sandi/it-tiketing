"use client";

import Link from "next/link";

export default function AuthenticatedAppErrorPage({
  error,
  retry,
  reset,
}: {
  error: Error & { digest?: string };
  retry?: () => void;
  reset?: () => void;
}) {
  const handleRetry = retry ?? reset;

  return (
    <div className="mx-auto max-w-xl py-10">
      <div className="space-y-4 rounded-xl border bg-[var(--surface)] p-6 shadow-xs">
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-red-700">
          Gagal Memuat Halaman
        </p>
        <h2 className="text-lg font-bold text-[var(--foreground)]">
          Terjadi gangguan saat memuat data
        </h2>
        <p className="text-sm text-[var(--secondary)]">
          {error.message || "Silakan muat ulang halaman atau kembali ke Dashboard."}
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() => handleRetry?.()}
            className="min-h-9 rounded-lg bg-[#1d4ed8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af]"
          >
            Coba Lagi
          </button>
          <Link
            href="/dashboard"
            className="inline-flex min-h-9 items-center rounded-lg border bg-[var(--surface)] px-4 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
