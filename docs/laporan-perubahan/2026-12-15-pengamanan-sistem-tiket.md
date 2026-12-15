# Laporan Perubahan Sistem IT Ticketing

**Tanggal:** 15 Desember 2026
**Periode kerja:** 14–15 Desember 2026
**Disusun untuk:** atasan, laporan mingguan

## Ringkasan

Minggu ini fokusnya mengamankan sistem tiket yang sudah dipakai, bukan menambah fitur. Dua celah keamanan di database sudah ditutup dan langsung aktif. Pembaruan aplikasi sudah dipasang di server utama. Arah proyek juga ditegaskan: sistem ini untuk kebutuhan internal Debito, dimulai dari site Terban, bukan untuk dijual ke perusahaan lain.

## Yang berubah

### 1. Celah "naik jabatan sendiri" ditutup (sudah aktif)

- **Masalah:** akun yang sudah login, misalnya akun staf IT, bisa mengubah perannya sendiri menjadi admin tanpa izin. Penyebabnya aturan akses lama di database yang tertinggal dari versi awal.
- **Perbaikan:** aturan lama itu dihapus. Sekarang peran pengguna hanya bisa diubah admin lewat halaman admin.
- **Dampak:** tidak ada yang berubah untuk pengguna. Saat diperiksa, data peran masih wajar (1 admin dan 4 staf IT), jadi tidak ada tanda celah ini pernah dipakai.

### 2. Akses langsung ke data dikunci (sudah aktif)

- **Masalah:** orang yang tahu caranya bisa membaca atau mengubah sebagian data tanpa lewat aplikasi. Contohnya daftar site dan jadwal IT bisa dibaca tanpa login.
- **Perbaikan:**
  - pengunjung yang tidak login tidak bisa lagi menulis atau membaca data internal;
  - akun yang login tidak bisa menghapus data secara langsung;
  - kode rahasia link status tiket tidak bisa diintip dari browser.
- **Dampak:** aplikasi tetap berjalan seperti biasa. Semua perubahan data tetap lewat aplikasi, yang sudah punya pemeriksaan sendiri.

### 3. Portal lapor publik lebih tahan penyalahgunaan (sudah aktif lewat pembaruan aplikasi)

- Pelapor tanpa akun tidak bisa lagi membanjiri antrian dengan tiket "darurat" (P0). Klaim darurat dibatasi per pengirim. Di atas batas itu, tiket tetap dibuat dengan prioritas normal.
- Fitur saran solusi otomatis (Cek Mandiri) diberi batas pemakaian, supaya kuota layanan AI yang berbayar tidak habis karena disalahgunakan.
- Pencarian nomor aset tidak bisa lagi dipakai untuk memancing data perangkat lain. Data itu termasuk ID AnyDesk dan UltraViewer.

### 4. Arah proyek ditegaskan: internal Debito Terban

- Rencana menjadikan sistem ini produk untuk dijual (SaaS) dihentikan. Dokumen dan kode yang sempat dibuat untuk itu disimpan sebagai arsip dan tidak dipakai.
- Urutan kerja kembali ke rencana internal: amankan fondasi dulu, lalu ukur pemakaian di Terban, baru tambah fitur.

### 5. Pembaruan aplikasi dipasang (sudah aktif)

- Semua perubahan di atas digabung ke versi utama aplikasi dan dipasang di server tanggal 15 Desember. Pemasangan berhasil.
- Pengecekan otomatis sebelum pemasangan juga diperbaiki, karena sebelumnya selalu gagal. Sekarang setiap perubahan dicek dulu sebelum digabung.

## Bukti pengujian

- 144 pengujian otomatis lolos.
- 31 pengecekan hak akses per jenis pengguna (tanpa login, user, GA, IT) lolos.
- Aplikasi berhasil dibangun dan halaman utama terbuka normal dengan data asli.
- Pemasangan ke server utama berhasil.

## Yang belum selesai

| Hal | Status | Yang dibutuhkan |
|---|---|---|
| Pengingat batas waktu (SLA) otomatis + alarm kalau macet | Sudah siap, belum dinyalakan | Pengisian 4 kunci rahasia di pengaturan database (oleh Miko) |
| Verifikasi anti-robot di form lapor (Cloudflare Turnstile, gratis) | Setengah jadi | Akun Cloudflare gratis |
| Mode gangguan massal (banyak laporan untuk satu masalah jadi satu tiket induk) | Belum mulai | - |
| Prioritas tiket dari pengguna login dihitung di server | Belum mulai | - |

Catatan: pengingat SLA otomatis selama ini ternyata tidak berjalan, karena pemicunya selalu gagal. Ini prioritas berikutnya.

## Langkah berikutnya

1. Uji coba seluruh fitur oleh tim IT (sedang berjalan).
2. Menyalakan pengingat SLA otomatis.
3. Verifikasi anti-robot di form lapor.
4. Mode gangguan massal.
