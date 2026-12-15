// Daftar "siapa di tim IT sedang mengerjakan apa" untuk halaman publik /lapor.
// Yang boleh keluar (keputusan MIko 15 Des 2026): nama petugas IT, nomor tiket,
// dan status. Detail masalah disamarkan "****" di tampilan.
// Tidak pernah: nama/kontak/ID pelapor, isi laporan, kategori, site, token, atau id.

export type BoardStaff = { id: string; nama: string };

export type BoardTicketRow = {
  status: string;
  itId: string | null;
  nomor: string;
};

export type BoardTask = { nomor: string; status: string };

export type StaffBoardEntry = {
  nama: string;
  tugas: BoardTask[];
  /** Jumlah tugas yang tidak ditampilkan karena melewati batas per petugas. */
  lainnya: number;
};

export const BOARD_STATUS_LABELS: Record<string, string> = {
  diproses: "Sedang dikerjakan",
  menunggu_user: "Menunggu jawaban pelapor",
  dijadwalkan_kunjungan: "Dijadwalkan kunjungan",
  menunggu_pengadaan: "Menunggu barang",
};

const STATUS_ORDER = Object.keys(BOARD_STATUS_LABELS);
const MAX_TUGAS_PER_PETUGAS = 5;

/**
 * Satu baris per petugas IT (yang tidak punya tugas tetap muncul), plus petugas
 * lain yang kebetulan memegang tiket aktif. Urutan: yang sedang mengerjakan dulu.
 */
export function buildStaffBoard(
  staff: BoardStaff[],
  tickets: BoardTicketRow[],
  namaLain: Map<string, string> = new Map(),
): StaffBoardEntry[] {
  const tugasPer = new Map<string, BoardTask[]>();
  for (const t of tickets) {
    if (!t.itId || !(t.status in BOARD_STATUS_LABELS)) continue;
    const list = tugasPer.get(t.itId) ?? [];
    list.push({ nomor: t.nomor, status: t.status });
    tugasPer.set(t.itId, list);
  }

  const ids = new Set(staff.map((s) => s.id));
  const semua: BoardStaff[] = [...staff];
  for (const id of tugasPer.keys()) {
    if (!ids.has(id)) semua.push({ id, nama: namaLain.get(id) ?? "Petugas IT" });
  }

  return semua
    .map((s) => {
      const tugas = (tugasPer.get(s.id) ?? []).sort(
        (a, b) =>
          STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
          a.nomor.localeCompare(b.nomor, "id"),
      );
      return {
        nama: s.nama.trim() || "Petugas IT",
        tugas: tugas.slice(0, MAX_TUGAS_PER_PETUGAS),
        lainnya: Math.max(0, tugas.length - MAX_TUGAS_PER_PETUGAS),
      };
    })
    .sort((a, b) => {
      const aktifA = a.tugas.some((t) => t.status === "diproses") ? 0 : a.tugas.length ? 1 : 2;
      const aktifB = b.tugas.some((t) => t.status === "diproses") ? 0 : b.tugas.length ? 1 : 2;
      return aktifA - aktifB || a.nama.localeCompare(b.nama, "id");
    });
}
