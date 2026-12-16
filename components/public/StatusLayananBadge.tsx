"use client";

import { useEffect, useState } from "react";
import { statusLayanan, type StatusLayanan } from "@/lib/jam-layanan";

// Halaman beranda dirender statis saat build, jadi status dihitung di browser
// saat halaman dibuka (dan diperbarui tiap menit), bukan dibekukan saat build.
export default function StatusLayananBadge() {
  const [status, setStatus] = useState<StatusLayanan | null>(null);

  useEffect(() => {
    const update = () => setStatus(statusLayanan(new Date()));
    update();
    const id = window.setInterval(update, 60_000);
    return () => window.clearInterval(id);
  }, []);

  if (!status) {
    return (
      <div className="inline-flex items-center gap-2 rounded-md border bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--secondary)]">
        <span aria-hidden="true" className="size-2 rounded-full bg-slate-400" />
        Layanan IT Debito Jogja
      </div>
    );
  }

  if (status.buka) {
    return (
      <div
        role="status"
        className="inline-flex items-center gap-2 rounded-md border bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--secondary)]"
      >
        <span aria-hidden="true" className="size-2 rounded-full bg-emerald-600" />
        Layanan IT Buka: Debito Jogja
      </div>
    );
  }

  return (
    <div role="status" className="space-y-1">
      <div className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">
        <span aria-hidden="true" className="size-2 rounded-full bg-slate-500" />
        Layanan IT Off (di luar jam kerja)
      </div>
      <p className="text-xs text-[var(--secondary)]">
        Masalah urgent yang bisa ditangani lewat remote tetap dilayani. Layanan
        normal buka lagi {status.bukaLagi}.
      </p>
    </div>
  );
}
