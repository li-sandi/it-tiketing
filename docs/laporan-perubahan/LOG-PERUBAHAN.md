# Log Perubahan Sistem IT Ticketing

Catatan perubahan untuk laporan ke atasan, urut dari yang terbaru. Satu entri per perubahan.

---

## 15 Desember 2026: Admin bisa mengganti kata sandi pengguna

**Status:** sudah aktif di server utama.

- **Apa:** di halaman Admin → Pengguna (Kelola User) sekarang ada tombol **Ganti sandi** di setiap baris pengguna. Admin mengetik kata sandi baru (minimal 8 karakter), lalu menekan Simpan.
- **Kenapa:** sebelumnya, kalau staf lupa kata sandi, kata sandinya hanya bisa diganti lewat dashboard Supabase. Cara itu teknis dan butuh akses khusus.
- **Dampak:**
  - Kata sandi lama langsung tidak berlaku.
  - Hanya admin yang bisa memakai fitur ini.
  - Setiap penggantian tercatat di log admin (siapa mengganti kata sandi siapa), tanpa mencatat kata sandinya.
  - Aplikasi tidak mengirim email ke pengguna, jadi admin perlu menyampaikan kata sandi baru secara langsung.
- **Bukti:**
  - 149 pengujian otomatis lolos.
  - Diuji di database lokal dengan akun uji: kata sandi lama ditolak, kata sandi baru bisa dipakai login, dan log admin tercatat.
  - Tampilan dicek di layar laptop dan HP.

---

## 15 Desember 2026: Pembaruan aplikasi dipasang

**Status:** sudah aktif di server utama.

- Semua perbaikan keamanan di bawah digabung ke versi utama aplikasi dan dipasang. Pemasangan berhasil.
- Pengecekan otomatis sebelum pemasangan juga diperbaiki. Sebelumnya pengecekan ini selalu gagal. Sekarang setiap perubahan dicek dulu sebelum digabung.
- **Bukti:**
  - 144 pengujian otomatis lolos.
  - 31 pengecekan hak akses per jenis pengguna lolos.
  - Halaman utama terbuka normal dengan data asli.

---

## 15 Desember 2026: Arah proyek ditegaskan, sistem internal Debito Terban

- Rencana menjadikan sistem ini produk untuk dijual (SaaS) dihentikan. Dokumen dan kode yang sempat dibuat untuk rencana itu disimpan sebagai arsip.
- Urutan kerja kembali ke rencana internal:
  1. amankan fondasi dulu;
  2. ukur pemakaian di Terban;
  3. baru tambah fitur.

---

## 15 Desember 2026: Akses langsung ke data dikunci

**Status:** sudah aktif.

- **Masalah:** orang yang tahu caranya bisa membaca atau mengubah sebagian data tanpa lewat aplikasi. Contohnya, daftar site dan jadwal IT bisa dibaca tanpa login.
- **Perbaikan:**
  - Pengunjung yang belum login tidak bisa lagi membaca atau mengubah data internal.
  - Akun yang sudah login tidak bisa menghapus data secara langsung.
  - Kode rahasia di link status tiket tidak bisa lagi diintip dari browser.
- **Dampak:** aplikasi berjalan seperti biasa.

---

## 15 Desember 2026: Celah "naik jabatan sendiri" ditutup

**Status:** sudah aktif.

- **Masalah:** akun yang sudah login bisa mengubah perannya sendiri menjadi admin. Penyebabnya adalah aturan akses lama di database.
- **Perbaikan:** aturan lama itu dihapus. Sekarang peran pengguna hanya bisa diubah oleh admin lewat halaman admin.
- **Dampak:** tidak ada perubahan bagi pengguna. Data peran masih wajar (1 admin, 4 staf IT), jadi tidak ada tanda celah ini pernah dipakai.

---

## 14 Desember 2026: Portal lapor publik lebih tahan penyalahgunaan

**Status:** sudah aktif sejak pembaruan 15 Desember.

- Pelapor tanpa akun tidak bisa lagi membanjiri antrian dengan tiket "darurat" (P0). Klaim darurat dibatasi per pengirim. Tiket di atas batas itu tetap dibuat, tetapi dengan prioritas normal.
- Fitur saran solusi otomatis (Cek Mandiri) diberi batas pemakaian, supaya kuota layanan AI yang berbayar tidak habis.
- Pencarian nomor aset tidak bisa lagi dipakai untuk memancing data perangkat lain, termasuk ID AnyDesk dan UltraViewer.

---

## Belum selesai (per 15 Desember 2026)

| Hal | Status | Yang dibutuhkan |
|---|---|---|
| Pengingat batas waktu (SLA) otomatis + alarm kalau macet | Siap, belum dinyalakan | Miko mengisi 4 kunci rahasia di pengaturan database |
| Verifikasi anti-robot di form lapor (Cloudflare Turnstile, gratis) | Setengah jadi | Akun Cloudflare gratis |
| Mode gangguan massal (banyak laporan untuk satu masalah digabung jadi satu tiket induk) | Belum mulai | - |
| Prioritas tiket dari pengguna login dihitung di server | Belum mulai | - |

Catatan: pengingat SLA otomatis selama ini ternyata tidak berjalan. Ini prioritas berikutnya.
