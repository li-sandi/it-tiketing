// Langkah "atasi sendiri" yang ditampilkan saat pelapor membuka form Lapor,
// dan checklist yang wajib dicentang sebelum tiket boleh dikirim.

export const SELF_HELP_TIPS: readonly string[] = [
  "Mulai ulang (restart) laptop atau aplikasi yang bermasalah.",
  "Cek kabel, Wi-Fi/LAN, dan VPN sudah tersambung.",
  "Tutup lalu buka lagi browser, atau coba browser lain.",
  "Cari masalah Anda di halaman Cara Atasi Sendiri.",
];

export type SelfHelpCheckItem = { id: string; label: string };

export const SELF_HELP_CHECKLIST: readonly SelfHelpCheckItem[] = [
  {
    id: "sudah-cek-panduan",
    label:
      "Saya sudah mengecek cara mengatasi sendiri (halaman Cara Atasi Sendiri atau saran Cek Mandiri di form ini).",
  },
  {
    id: "sudah-coba",
    label:
      "Saya sudah mencoba langkahnya tetapi masalah masih ada, atau masalah ini memang perlu tim IT (misalnya permintaan barang atau akun).",
  },
];

export function isSelfHelpChecklistComplete(
  checked: Readonly<Record<string, boolean>>,
): boolean {
  return SELF_HELP_CHECKLIST.every((item) => checked[item.id] === true);
}
