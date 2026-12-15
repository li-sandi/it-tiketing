import Link from "next/link";
import PublicHeader from "@/components/layout/PublicHeader";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <PublicHeader />

      <main className="mx-auto flex w-full max-w-xl flex-1 items-center justify-center px-4 py-12">
        <div className="w-full space-y-4 rounded-xl border bg-[var(--surface)] p-6 text-center shadow-xs sm:p-8">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-blue-700">
            404 · Halaman Tidak Ditemukan
          </p>
          <h1 className="text-2xl font-bold text-[var(--foreground)]">
            Halaman tidak tersedia
          </h1>
          <p className="text-sm text-[var(--secondary)]">
            Tautan yang Anda buka mungkin telah berpindah, kedaluwarsa, atau
            token tiket tidak valid.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href="/"
              className="inline-flex min-h-10 items-center rounded-lg bg-[#1d4ed8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e40af]"
            >
              Ke Beranda
            </Link>
            <Link
              href="/lapor"
              className="inline-flex min-h-10 items-center rounded-lg border bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
            >
              Buat Tiket Gangguan
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
