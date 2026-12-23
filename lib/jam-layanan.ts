// Jam layanan IT: Senin s.d. Jumat, 08.00-17.00 WIB (Asia/Jakarta, UTC+7, tanpa DST).
// Dihitung dari jam WIB, bukan jam server/perangkat, supaya hasilnya sama di mana pun.

export const JAM_BUKA = 8;
export const JAM_TUTUP = 17;

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const NAMA_HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export type StatusLayanan = {
  buka: boolean;
  /** Teks kapan layanan buka lagi, contoh "besok pukul 08.00 WIB". Kosong saat buka. */
  bukaLagi: string;
};

export function statusLayanan(now: Date): StatusLayanan {
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  const hari = wib.getUTCDay(); // 0 = Minggu
  const jam = wib.getUTCHours();
  const hariKerja = hari >= 1 && hari <= 5;

  if (hariKerja && jam >= JAM_BUKA && jam < JAM_TUTUP) {
    return { buka: true, bukaLagi: "" };
  }

  // Cari hari kerja berikutnya yang jam bukanya belum lewat.
  let selisih = hariKerja && jam < JAM_BUKA ? 0 : 1;
  while (true) {
    const h = (hari + selisih) % 7;
    if (h >= 1 && h <= 5) break;
    selisih += 1;
  }
  const pukul = `pukul ${String(JAM_BUKA).padStart(2, "0")}.00 WIB`;
  const kapan =
    selisih === 0 ? "hari ini" : selisih === 1 ? "besok" : NAMA_HARI[(hari + selisih) % 7];
  return { buka: false, bukaLagi: `${kapan} ${pukul}` };
}
