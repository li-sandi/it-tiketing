"use client";

import Link from "next/link";

export default function RootErrorPage({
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
    <main className="mx-auto flex min-h-screen w-full max-w-xl items-center justify-center bg-[var(--background)] px-4 py-12">
      <div className="w-full space-y-4 rounded-xl border bg-[var(--surface)] p-6 text-center shadow-xs sm:p-8">
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-red-700">
          Terjadi Kesalahan Sistem
        </p>
        <h1 className="text-xl font-bold text-[var(--foreground)]">
          Halaman gagal dimuat
        </h1>
        <p className="text-sm text-[var(--secondary)]">
          {error.message || "Terjadi kendala sementara saat memproses permintaan."}
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => handleRetry?.()}
            className="min-h-10 rounded-lg bg-[#1d4ed8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e40af]"
          >
            Coba Muat Ulang
          </button>
          <Link
            href="/"
            className="inline-flex min-h-10 items-center rounded-lg border bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            Ke Beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
