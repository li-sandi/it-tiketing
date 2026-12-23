"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Panel IT/admin di halaman tiket: jadikan tiket ini induk gangguan massal,
 * atau akhiri gangguan yang sedang aktif.
 */
export default function InsidenMassalPanel({
  ticketId,
  adalahInduk,
  adaInsidenLain,
  judulAktif,
  dimulaiPada,
}: {
  ticketId: string;
  adalahInduk: boolean;
  adaInsidenLain: boolean;
  judulAktif: string | null;
  dimulaiPada: string | null;
}) {
  const router = useRouter();
  const [judul, setJudul] = useState("");
  const [semuaSite, setSemuaSite] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function kirim(method: "POST" | "DELETE") {
    setSibuk(true);
    setError(null);
    try {
      const res = await fetch("/api/insiden-massal", {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "POST" ? JSON.stringify({ indukId: ticketId, judul: judul.trim(), semuaSite }) : undefined,
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Gagal menyimpan.");
        return;
      }
      router.refresh();
    } catch {
      setError("Tidak dapat menghubungi server.");
    } finally {
      setSibuk(false);
    }
  }

  if (adalahInduk) {
    return (
      <section className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-950 shadow-xs">
        <p className="font-semibold">Mode gangguan massal aktif: {judulAktif}</p>
        <p className="mt-1 text-xs">
          Sejak{" "}
          {dimulaiPada
            ? new Intl.DateTimeFormat("id-ID", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Jakarta",
              }).format(new Date(dimulaiPada))
            : "-"}{" "}
          WIB. Laporan baru dengan kategori yang sama otomatis digabung ke tiket
          ini, dan halaman lapor menampilkan banner. Saat tiket ini selesai,
          laporan yang digabung ikut selesai.
        </p>
        <button
          type="button"
          onClick={() => kirim("DELETE")}
          disabled={sibuk}
          className="mt-3 min-h-10 rounded-lg border border-red-400 bg-white px-4 text-sm font-semibold text-red-800 hover:bg-red-100 disabled:opacity-60"
        >
          {sibuk ? "Menyimpan..." : "Akhiri gangguan massal"}
        </button>
        {error && <p role="alert" className="mt-2 text-xs text-red-800">{error}</p>}
      </section>
    );
  }

  return (
    <details className="rounded-xl border bg-[var(--surface)] p-4 text-sm shadow-xs">
      <summary className="cursor-pointer font-semibold text-[var(--foreground)]">
        Jadikan gangguan massal
      </summary>
      <p className="mt-2 text-xs text-[var(--secondary)]">
        Pakai saat banyak orang mengalami masalah yang sama (mis. internet
        kantor mati). Halaman lapor akan menampilkan banner, dan laporan baru
        dengan kategori yang sama digabung ke tiket ini.
        {adaInsidenLain && " Gangguan massal lain yang sedang aktif akan diganti."}
      </p>
      <label htmlFor="judul-insiden" className="mt-3 block text-xs font-medium">
        Judul yang dilihat pelapor
      </label>
      <input
        id="judul-insiden"
        value={judul}
        onChange={(e) => setJudul(e.target.value)}
        maxLength={140}
        placeholder="Contoh: Internet kantor Terban mati"
        className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
      />
      <label className="mt-2 flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={semuaSite}
          onChange={(e) => setSemuaSite(e.target.checked)}
        />
        Berlaku untuk semua site (bukan hanya site tiket ini)
      </label>
      <button
        type="button"
        onClick={() => kirim("POST")}
        disabled={sibuk || judul.trim().length < 5}
        className="mt-3 min-h-10 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
      >
        {sibuk ? "Menyimpan..." : "Nyalakan mode gangguan massal"}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </details>
  );
}
