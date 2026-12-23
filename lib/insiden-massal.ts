/**
 * Mode gangguan massal (F2-4).
 *
 * Saat satu masalah menimpa banyak orang (internet kantor mati, server down),
 * IT menandai satu tiket sebagai tiket induk. Selama mode aktif:
 * - /lapor dan Buat Tiket menampilkan banner + tombol "Saya juga terdampak",
 *   jadi orang tidak perlu membuat tiket baru;
 * - laporan baru dengan kategori yang sama (dan site yang sama) otomatis
 *   digabung ke tiket induk, dan memakai kuota darurat, bukan kuota biasa.
 *
 * Disimpan di settings.insiden_massal (tidak perlu tabel baru, lihat
 * docs/saas-paket/03-ERD-DAN-FASE.md).
 */

export const KUNCI_INSIDEN_MASSAL = "insiden_massal";

export type InsidenMassal = {
  aktif: boolean;
  induk_id: string | null;
  nomor_induk: string | null;
  judul: string;
  category_id: string | null;
  site_id: string | null;
  diaktifkan_oleh: string | null;
  dimulai_pada: string | null;
};

export const INSIDEN_NONAKTIF: InsidenMassal = {
  aktif: false,
  induk_id: null,
  nomor_induk: null,
  judul: "",
  category_id: null,
  site_id: null,
  diaktifkan_oleh: null,
  dimulai_pada: null,
};

export const JUDUL_INSIDEN_MAKS = 140;

/** Bersihkan nilai dari database; apa pun yang rusak dianggap nonaktif. */
export function normalisasiInsiden(raw: unknown): InsidenMassal {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return INSIDEN_NONAKTIF;
  }
  const r = raw as Record<string, unknown>;
  const teks = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const indukId = teks(r.induk_id);
  const judul = teks(r.judul)?.slice(0, JUDUL_INSIDEN_MAKS) ?? "";
  if (r.aktif !== true || !indukId || !judul) return INSIDEN_NONAKTIF;
  return {
    aktif: true,
    induk_id: indukId,
    nomor_induk: teks(r.nomor_induk),
    judul,
    category_id: teks(r.category_id),
    site_id: teks(r.site_id),
    diaktifkan_oleh: teks(r.diaktifkan_oleh),
    dimulai_pada: teks(r.dimulai_pada),
  };
}

/**
 * Laporan baru dianggap bagian dari gangguan bila kategorinya sama dan,
 * kalau gangguan terbatas pada satu site, site-nya juga sama.
 */
export function laporanCocokInsiden(
  insiden: InsidenMassal,
  laporan: { categoryId: string; siteId: string | null },
): boolean {
  if (!insiden.aktif || !insiden.induk_id || !insiden.category_id) return false;
  if (insiden.category_id !== laporan.categoryId) return false;
  if (insiden.site_id && laporan.siteId && insiden.site_id !== laporan.siteId) {
    return false;
  }
  return true;
}

/** Versi aman untuk halaman publik: tanpa id pengaktif. */
export function insidenUntukPublik(insiden: InsidenMassal) {
  if (!insiden.aktif) return null;
  return {
    judul: insiden.judul,
    nomorInduk: insiden.nomor_induk,
    categoryId: insiden.category_id,
    siteId: insiden.site_id,
    dimulaiPada: insiden.dimulai_pada,
  };
}

export type InsidenPublik = NonNullable<ReturnType<typeof insidenUntukPublik>>;
