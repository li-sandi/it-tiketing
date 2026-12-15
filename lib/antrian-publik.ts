// Ringkasan antrian tim IT yang aman ditampilkan di halaman publik /lapor.
// Sengaja hanya berisi angka dan nama grup kategori: tanpa deskripsi, nomor
// tiket, nama pelapor, site, atau nama petugas.

export type QueueTicketRow = {
  status: string;
  prioritas: string | null;
  grup: string | null;
};

export type PublicQueueSummary = {
  /** Tiket yang sedang dikerjakan petugas IT saat ini. */
  sedangDikerjakan: number;
  /** Tiket baru yang belum diambil petugas. */
  menungguGiliran: number;
  /** Tiket yang tertahan menunggu pelapor, jadwal kunjungan, atau barang. */
  menungguPihakLain: number;
  /** Gangguan mendesak (P0/P1) yang belum selesai; ini yang didahulukan. */
  mendesak: number;
  /** Grup masalah yang sedang dikerjakan, terbanyak dulu (maks. 4). */
  jenisDikerjakan: Array<{ grup: string; jumlah: number }>;
};

const MENUNGGU_PIHAK_LAIN = new Set([
  "menunggu_user",
  "dijadwalkan_kunjungan",
  "menunggu_pengadaan",
]);

export const OPEN_STATUSES = [
  "baru",
  "diproses",
  "menunggu_user",
  "dijadwalkan_kunjungan",
  "menunggu_pengadaan",
] as const;

const MAX_JENIS = 4;

export function summarizeQueue(rows: QueueTicketRow[]): PublicQueueSummary {
  const summary: PublicQueueSummary = {
    sedangDikerjakan: 0,
    menungguGiliran: 0,
    menungguPihakLain: 0,
    mendesak: 0,
    jenisDikerjakan: [],
  };
  const perGrup = new Map<string, number>();

  for (const row of rows) {
    if (row.status === "diproses") {
      summary.sedangDikerjakan += 1;
      const grup = row.grup?.trim() || "Lainnya";
      perGrup.set(grup, (perGrup.get(grup) ?? 0) + 1);
    } else if (row.status === "baru") {
      summary.menungguGiliran += 1;
    } else if (MENUNGGU_PIHAK_LAIN.has(row.status)) {
      summary.menungguPihakLain += 1;
    } else {
      continue; // selesai/ditutup/status asing tidak dihitung
    }

    if (row.prioritas === "P0" || row.prioritas === "P1") {
      summary.mendesak += 1;
    }
  }

  summary.jenisDikerjakan = [...perGrup.entries()]
    .map(([grup, jumlah]) => ({ grup, jumlah }))
    .sort((a, b) => b.jumlah - a.jumlah || a.grup.localeCompare(b.grup, "id"))
    .slice(0, MAX_JENIS);

  return summary;
}

/** Satu kalimat status tim IT untuk pelapor, selalu terisi (juga saat kosong). */
export function queueHeadline(summary: PublicQueueSummary): string {
  const { sedangDikerjakan, menungguGiliran, menungguPihakLain } = summary;
  if (sedangDikerjakan + menungguGiliran + menungguPihakLain === 0) {
    return "Tim IT sedang tidak menangani tiket. Laporan Anda bisa langsung dikerjakan.";
  }
  const awal =
    sedangDikerjakan > 0
      ? `Tim IT sedang mengerjakan ${sedangDikerjakan} tiket`
      : "Tim IT sedang tidak mengerjakan tiket";
  const antre =
    menungguGiliran > 0 ? `, ${menungguGiliran} tiket menunggu giliran` : "";
  return `${awal}${antre}.`;
}
