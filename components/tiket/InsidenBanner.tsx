"use client";

import { useState, useSyncExternalStore } from "react";
import type { InsidenPublik } from "@/lib/insiden-massal";

/**
 * Banner gangguan massal di halaman lapor dan buat tiket. Pelapor cukup
 * menekan "Saya juga terdampak" tanpa membuat tiket baru.
 */
export default function InsidenBanner({ insiden }: { insiden: InsidenPublik }) {
  const kunci = `insiden-terdampak:${insiden.dimulaiPada ?? insiden.nomorInduk ?? "aktif"}`;
  const sudahTercatat = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return window.localStorage.getItem(kunci) !== null;
      } catch {
        // localStorage bisa diblokir browser; tombol tetap bisa dipakai.
        return false;
      }
    },
    () => false,
  );
  const [status, setStatus] = useState<"siap" | "mengirim" | "tercatat" | "gagal">("siap");
  const [pesan, setPesan] = useState<string | null>(null);
  const tampilTercatat = status === "tercatat" || (sudahTercatat && status === "siap");

  async function tandaiTerdampak() {
    setStatus("mengirim");
    setPesan(null);
    try {
      const res = await fetch("/api/insiden-massal/terdampak", { method: "POST" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setStatus("gagal");
        setPesan(data.error ?? "Gagal mencatat. Coba lagi.");
        return;
      }
      try {
        window.localStorage.setItem(kunci, "1");
      } catch {
        // abaikan
      }
      setStatus("tercatat");
    } catch {
      setStatus("gagal");
      setPesan("Tidak dapat menghubungi server. Coba lagi.");
    }
  }

  return (
    <section
      role="status"
      className="mb-6 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-950 shadow-xs"
    >
      <p className="font-semibold">Gangguan sedang ditangani: {insiden.judul}</p>
      <p className="mt-1 text-xs leading-relaxed">
        Tim IT sudah mengetahui masalah ini
        {insiden.nomorInduk ? ` (tiket ${insiden.nomorInduk})` : ""} dan sedang
        memperbaikinya. Kalau masalah Anda sama, tidak perlu membuat laporan
        baru. Cukup tekan tombol di bawah supaya tim tahu berapa orang yang
        terdampak.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {tampilTercatat ? (
          <span className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
            Terima kasih, Anda sudah tercatat terdampak.
          </span>
        ) : (
          <button
            type="button"
            onClick={tandaiTerdampak}
            disabled={status === "mengirim"}
            className="min-h-10 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
          >
            {status === "mengirim" ? "Mencatat..." : "Saya juga terdampak"}
          </button>
        )}
        <span className="text-xs text-red-900">
          Masalah Anda berbeda? Silakan isi formulir seperti biasa.
        </span>
      </div>
      {pesan && (
        <p role="alert" className="mt-2 text-xs font-medium text-red-800">
          {pesan}
        </p>
      )}
    </section>
  );
}
