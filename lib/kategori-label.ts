// Nama kelompok di database memakai istilah IT. Di layar pelapor ditampilkan
// dengan bahasa sehari-hari; kelompok baru yang belum dipetakan tampil apa adanya.
const GROUP_LABELS: Record<string, { title: string; hint: string }> = {
  "Network & VPN": {
    title: "Internet, Jaringan & VPN",
    hint: "Internet mati atau lambat, VPN tidak bisa tersambung",
  },
  "Hardware & Periferal": {
    title: "Perangkat & Aksesoris",
    hint: "Headset, mouse, charger, kabel, printer, laptop rusak",
  },
  "Laptop Lifecycle & Performa": {
    title: "Laptop Lemot & Setup Laptop",
    hint: "Laptop lemot atau panas, tambah RAM, siapkan laptop baru",
  },
  "Software & Aplikasi": {
    title: "Aplikasi & Windows",
    hint: "Genesys, MicroSIP, WPS error, instal aplikasi atau Windows",
  },
};

// Label untuk ringkasan antrian publik saja (kategori internal tidak muncul di form).
const QUEUE_ONLY_LABELS: Record<string, string> = {
  "Internal IT": "Pekerjaan internal tim IT",
};

export function groupLabel(group: string) {
  return GROUP_LABELS[group] ?? { title: QUEUE_ONLY_LABELS[group] ?? group, hint: "" };
}
