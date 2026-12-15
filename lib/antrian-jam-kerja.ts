// Aturan antrian di luar jam kerja (migrasi 0039).
//
// Database adalah sumber kebenaran: trigger `trg_tunda_antrian_luar_jam_kerja`
// mengisi `tickets.antri_mulai`. Fungsi di sini meniru aturan yang sama untuk
// tampilan (antrian IT, halaman status, notifikasi) dan untuk diuji.
//
// - Tiket yang bisa ditangani remote/internet: selalu langsung masuk antrian.
// - Tiket yang butuh cek hardware (kategori wajib nomor aset dan ditangani
//   onsite) yang masuk di luar jam kerja: ditahan sampai jam kerja berikutnya.

const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const JAM_MULAI_DEFAULT = "08:00";
export const JAM_SELESAI_DEFAULT = "17:00";

export type JamKerjaConfig = {
  /** 0 = Minggu ... 6 = Sabtu, sama dengan Date#getDay. */
  workdays?: readonly number[];
  holidays?: readonly string[];
  jam_mulai?: string;
  jam_selesai?: string;
};

function toMinutes(value: string) {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

function resolveJam(config: JamKerjaConfig) {
  let mulai = TIME_PATTERN.test(config.jam_mulai ?? "")
    ? toMinutes(config.jam_mulai as string)
    : toMinutes(JAM_MULAI_DEFAULT);
  let selesai = TIME_PATTERN.test(config.jam_selesai ?? "")
    ? toMinutes(config.jam_selesai as string)
    : toMinutes(JAM_SELESAI_DEFAULT);
  if (mulai >= selesai) {
    mulai = toMinutes(JAM_MULAI_DEFAULT);
    selesai = toMinutes(JAM_SELESAI_DEFAULT);
  }
  return { mulai, selesai };
}

function isHariKerja(wib: Date, config: JamKerjaConfig) {
  const workdays = config.workdays?.length ? config.workdays : [1, 2, 3, 4, 5];
  const dateKey = wib.toISOString().slice(0, 10);
  return (
    workdays.includes(wib.getUTCDay()) &&
    !(config.holidays ?? []).includes(dateKey)
  );
}

/** Waktu paling awal tiket boleh dikerjakan: `at` sendiri kalau masih jam kerja. */
export function mulaiJamKerjaBerikutnyaWib(
  at: Date,
  config: JamKerjaConfig = {},
): Date {
  const { mulai, selesai } = resolveJam(config);
  // Representasi jam dinding WIB di dalam getter UTC.
  const wib = new Date(at.getTime() + JAKARTA_OFFSET_MS);
  const menitSekarang = wib.getUTCHours() * 60 + wib.getUTCMinutes();

  const startOfDay = (d: Date) => {
    const copy = new Date(d.getTime());
    copy.setUTCHours(0, 0, 0, 0);
    return new Date(copy.getTime() + mulai * 60_000 - JAKARTA_OFFSET_MS);
  };

  if (isHariKerja(wib, config) && menitSekarang < selesai) {
    if (menitSekarang >= mulai) return new Date(at.getTime());
    return startOfDay(wib);
  }

  const candidate = new Date(wib.getTime());
  for (let i = 0; i < 60; i++) {
    candidate.setUTCDate(candidate.getUTCDate() + 1);
    if (isHariKerja(candidate, config)) return startOfDay(candidate);
  }
  // Konfigurasi tanpa hari kerja: jangan menahan tiket.
  return new Date(at.getTime());
}

export function isDalamJamKerjaWib(at: Date, config: JamKerjaConfig = {}) {
  return mulaiJamKerjaBerikutnyaWib(at, config).getTime() === at.getTime();
}

export function butuhCekHardware(input: {
  butuh_aset: boolean | null | undefined;
  bisa_remote: boolean | null | undefined;
  penanganan: string | null | undefined;
}) {
  if (!input.butuh_aset) return false;
  return !input.bisa_remote || input.penanganan === "onsite";
}

/** Waktu tiket masuk antrian, atau null kalau langsung masuk. */
export function hitungAntriMulai(
  input: {
    dibuatPada: Date;
    butuh_aset: boolean | null | undefined;
    bisa_remote: boolean | null | undefined;
    penanganan: string | null | undefined;
  },
  config: JamKerjaConfig = {},
): Date | null {
  if (!butuhCekHardware(input)) return null;
  const mulai = mulaiJamKerjaBerikutnyaWib(input.dibuatPada, config);
  return mulai.getTime() > input.dibuatPada.getTime() ? mulai : null;
}

export function isMenungguJamKerja(
  antriMulai: string | null | undefined,
  now: Date = new Date(),
) {
  if (!antriMulai) return false;
  const time = new Date(antriMulai).getTime();
  return Number.isFinite(time) && time > now.getTime();
}

export function formatAntriMulai(antriMulai: string | Date) {
  const date = typeof antriMulai === "string" ? new Date(antriMulai) : antriMulai;
  const tanggal = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Jakarta",
  }).format(date);
  const jam = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  })
    .format(date)
    .replace(":", ".");
  return `${tanggal} pukul ${jam} WIB`;
}
