// Format ID karyawan Debito: "DB" + 9 angka = tahun join (2) + bulan join (2)
// + nomor urut (5). Contoh: DB250102183 (join Januari 2025, urutan 02183).
export const EMPLOYEE_ID_PATTERN = /^DB\d{2}(0[1-9]|1[0-2])\d{5}$/;

// Terima huruf kecil, spasi/tanda hubung, atau 9 angka tanpa "DB",
// lalu simpan dalam bentuk baku "DB#########".
export function normalizeEmployeeId(value: string): string {
  const compact = value.toUpperCase().replace(/[\s-]+/g, "");
  return /^\d{9}$/.test(compact) ? `DB${compact}` : compact;
}

export function isValidEmployeeId(value: string): boolean {
  return EMPLOYEE_ID_PATTERN.test(normalizeEmployeeId(value));
}
