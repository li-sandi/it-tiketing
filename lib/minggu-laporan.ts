const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Minggu ISO-8601 (Senin pertama, minggu berisi Kamis) menurut jam WIB. */
export function currentIsoWeekKey(date = new Date()): string {
  const wib = new Date(date.getTime() + WIB_OFFSET_MS);
  const day = new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()));
  const dayNum = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - dayNum);
  const isoYear = day.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((day.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${isoYear}-W${String(week).padStart(2, "0")}`;
}

export function tahunKuartalWib(date = new Date()): { tahun: number; kuartal: 1 | 2 | 3 | 4 } {
  const wib = new Date(date.getTime() + WIB_OFFSET_MS);
  return {
    tahun: wib.getUTCFullYear(),
    kuartal: (Math.floor(wib.getUTCMonth() / 3) + 1) as 1 | 2 | 3 | 4,
  };
}
