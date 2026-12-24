"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { batalkanBarang, putuskanBarang } from "@/app/(app)/tiket/[id]/actions";
import { useToast } from "@/components/ui/ToastProvider";

const BARANG_LAIN = "__lain__";

export type PilihanStok = {
  kode: string;
  nama: string;
  satuan: string;
  bebas: number;
};

/**
 * Keputusan barang oleh IT pemegang tiket: setelah memeriksa, IT memilih apakah
 * perlu barang. Tanpa keputusan ini stok tidak dipesan dan GA tidak dihubungi.
 */
export default function BarangPanel({
  ticketId,
  permintaan,
  bolehMemutuskan,
  bolehMembatalkan,
  stok,
  saranKode,
}: {
  ticketId: string;
  permintaan: { nama: string; alasan: string | null; keterangan: string } | null;
  bolehMemutuskan: boolean;
  bolehMembatalkan: boolean;
  stok: PilihanStok[];
  saranKode: string | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [pilihan, setPilihan] = useState(
    stok.some((item) => item.kode === saranKode) ? (saranKode ?? "") : "",
  );
  const [barangLain, setBarangLain] = useState("");
  const [alasan, setAlasan] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const dipilih = stok.find((item) => item.kode === pilihan);
  const perluPengadaan =
    pilihan === BARANG_LAIN || (dipilih !== undefined && dipilih.bebas <= 0);

  function jalankan(aksi: () => Promise<{ error?: string; notice?: string }>) {
    setError(null);
    startTransition(async () => {
      const hasil = await aksi();
      if (hasil.error) {
        setError(hasil.error);
        toast(hasil.error, "error");
        return;
      }
      toast(hasil.notice ?? "Tersimpan.", "success");
      setOpen(false);
      setAlasan("");
      router.refresh();
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    jalankan(() =>
      putuskanBarang(ticketId, {
        stockKode: pilihan === BARANG_LAIN ? null : pilihan,
        barangNama: pilihan === BARANG_LAIN ? barangLain : "",
        alasan,
      }),
    );
  }

  const pesanError = error && (
    <p role="alert" className="mt-2 text-sm text-red-700">
      {error}
    </p>
  );

  if (permintaan) {
    return (
      <section className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-[var(--foreground)]">
          Barang yang dibutuhkan: {permintaan.nama}
        </h2>
        {permintaan.alasan && (
          <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--secondary)]">
            Hasil cek IT: {permintaan.alasan}
          </p>
        )}
        <p className="mt-1 text-sm text-[var(--secondary)]">{permintaan.keterangan}</p>
        {bolehMembatalkan && (
          <button
            type="button"
            disabled={pending}
            onClick={() => jalankan(() => batalkanBarang(ticketId))}
            className="mt-3 min-h-10 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
          >
            {pending ? "Membatalkan" : "Batalkan, ada solusi lain"}
          </button>
        )}
        {pesanError}
      </section>
    );
  }

  if (!bolehMemutuskan) return null;

  return (
    <section className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
      <h2 className="text-sm font-semibold text-[var(--foreground)]">Perlu barang?</h2>
      <p className="mt-1 text-sm text-[var(--secondary)]">
        Periksa perangkatnya dulu. Kalau bisa beres tanpa barang, langsung
        selesaikan tiketnya.
      </p>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-3 min-h-10 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-[var(--surface-muted)]"
        >
          Butuh barang atau ganti aset
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          <div>
            <label htmlFor="barang-pilihan" className="mb-1 block text-sm font-medium">
              Barang
            </label>
            <select
              id="barang-pilihan"
              value={pilihan}
              onChange={(event) => setPilihan(event.target.value)}
              required
              className="min-h-10 w-full rounded-lg border px-3 py-2 text-sm"
            >
              <option value="">Pilih barang</option>
              {stok.map((item) => (
                <option key={item.kode} value={item.kode}>
                  {item.nama} ({item.bebas > 0 ? `${item.bebas} ${item.satuan} bebas` : "stok kosong"})
                </option>
              ))}
              <option value={BARANG_LAIN}>Barang lain atau ganti aset</option>
            </select>
          </div>
          {pilihan === BARANG_LAIN && (
            <div>
              <label htmlFor="barang-lain" className="mb-1 block text-sm font-medium">
                Nama barang atau aset
              </label>
              <input
                id="barang-lain"
                value={barangLain}
                onChange={(event) => setBarangLain(event.target.value)}
                required
                minLength={3}
                maxLength={120}
                placeholder="Contoh: USB to jack audio"
                className="min-h-10 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
          )}
          <div>
            <label htmlFor="barang-alasan" className="mb-1 block text-sm font-medium">
              Hasil pengecekan
            </label>
            <textarea
              id="barang-alasan"
              value={alasan}
              onChange={(event) => setAlasan(event.target.value)}
              required
              minLength={5}
              maxLength={1000}
              rows={3}
              placeholder="Contoh: Sudah dicoba di laptop lain, speaker kiri tetap mati."
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
            <p className="mt-1 text-xs text-[var(--muted)]">
              Catatan ini bisa dibaca GA dan pelapor.
            </p>
          </div>
          {pilihan && (
            <p className="text-sm text-[var(--secondary)]">
              {perluPengadaan
                ? "Permintaan dikirim ke GA untuk disetujui. Tiket menunggu pengadaan dan SLA dijeda."
                : "Satu unit dipesan dari stok untuk tiket ini."}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={pending}
              className="min-h-10 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
            >
              {pending ? "Menyimpan" : perluPengadaan ? "Minta ke GA" : "Pesan barang"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setOpen(false)}
              className="min-h-10 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
            >
              Batal
            </button>
          </div>
        </form>
      )}
      {pesanError}
    </section>
  );
}
