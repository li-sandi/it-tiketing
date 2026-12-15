"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import MarkdownSteps from "@/components/ui/MarkdownSteps";

export type PublicGuideArticle = {
  id: string;
  judul: string;
  grup: string;
  masalah: string;
  solusi: string;
  kata_kunci: string[];
  diperbarui_pada: string;
};

export default function PublicGuidesClient({
  articles,
}: {
  articles: PublicGuideArticle[];
}) {
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("Semua");

  const groups = useMemo(
    () => Array.from(new Set(articles.map((a) => a.grup))).sort(),
    [articles],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles.filter((a) => {
      if (groupFilter !== "Semua" && a.grup !== groupFilter) return false;
      if (!q) return true;
      return (
        a.judul.toLowerCase().includes(q) ||
        a.masalah.toLowerCase().includes(q) ||
        a.solusi.toLowerCase().includes(q) ||
        a.kata_kunci.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [articles, search, groupFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3 rounded-xl border bg-[var(--surface)] p-4 shadow-xs">
        <input
          type="search"
          aria-label="Cari panduan atau masalah IT"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari masalah (misal: VPN, MicroSIP, RAM, printer)"
          className="min-w-52 flex-1 rounded-lg border px-3 py-2 text-sm"
        />
        <select
          aria-label="Filter kelompok panduan"
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
          className="rounded-lg border px-3 py-2 text-sm"
        >
          <option value="Semua">Semua Kelompok</option>
          {groups.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border bg-[var(--surface)] p-8 text-center shadow-xs">
          <p className="text-sm font-medium text-[var(--foreground)]">
            Belum ada panduan yang cocok dengan pencarian Anda.
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Jika kendala masih terjadi, silakan buat tiket gangguan agar tim IT segera membantu.
          </p>
          <Link
            href="/lapor"
            className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-[#1d4ed8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e40af]"
          >
            Buat Tiket Gangguan
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((article) => (
            <details
              key={article.id}
              className="group rounded-xl border bg-[var(--surface)] p-5 shadow-xs"
            >
              <summary className="flex cursor-pointer list-none items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-block rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800">
                    {article.grup}
                  </span>
                  <h2 className="text-base font-semibold text-[var(--foreground)] group-open:text-blue-700">
                    {article.judul}
                  </h2>
                  <p className="text-xs text-[var(--secondary)]">
                    {article.masalah}
                  </p>
                </div>
                <span className="mt-1 shrink-0 rounded-md border bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--secondary)]">
                  Lihat langkah
                </span>
              </summary>
              <div className="mt-4 border-t pt-4">
                <MarkdownSteps content={article.solusi} />
              </div>
            </details>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-[var(--surface-muted)] p-5">
        <div>
          <p className="text-sm font-semibold text-[var(--foreground)]">
            Masalah belum teratasi dengan panduan di atas?
          </p>
          <p className="text-xs text-[var(--secondary)]">
            Kirim laporan gangguan agar tim IT Debito Jogja menindaklanjuti sesuai SLA.
          </p>
        </div>
        <Link
          href="/lapor"
          className="inline-flex min-h-10 items-center rounded-lg bg-[#1d4ed8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e40af]"
        >
          Buat Tiket Gangguan
        </Link>
      </div>
    </div>
  );
}
