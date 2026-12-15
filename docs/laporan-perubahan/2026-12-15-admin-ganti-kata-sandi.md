# Laporan Perubahan: Admin Bisa Mengganti Kata Sandi Pengguna

**Tanggal:** 15 Desember 2026
**Status:** selesai diuji, menunggu persetujuan untuk dipasang di server utama

## Apa yang berubah

Di halaman **Admin → Pengguna (Kelola User)** sekarang ada kolom **Kata Sandi** dengan tombol **Ganti sandi** di setiap baris pengguna. Admin cukup mengetik kata sandi baru (minimal 8 karakter) lalu menekan Simpan.

## Kenapa

Sebelumnya, kalau staf lupa kata sandi, satu-satunya cara menggantinya adalah lewat dashboard Supabase. Cara itu teknis dan hanya bisa dilakukan orang yang punya akses ke dashboard. Sekarang admin bisa menggantinya langsung dari aplikasi.

## Dampak bagi pengguna

- Staf yang lupa kata sandi cukup menghubungi admin, dan kata sandinya bisa diganti dalam hitungan detik.
- Kata sandi lama langsung tidak berlaku lagi.
- Hanya akun **admin** yang bisa memakai fitur ini.
- Setiap penggantian dicatat di log admin: siapa yang mengganti, dan kata sandi milik siapa. Kata sandinya sendiri tidak pernah ikut dicatat.

## Bukti pengujian

- 5 pengujian otomatis baru lolos:
  - pengguna yang bukan admin ditolak;
  - kata sandi yang terlalu pendek atau terlalu panjang ditolak;
  - pengguna yang tidak dikenal ditolak;
  - kata sandi tidak ikut tercatat di log.
- Total 149 pengujian otomatis lolos.
- Diuji di browser dengan database uji lokal, memakai akun uji (bukan data asli):
  - admin mengganti kata sandi akun IT uji dan muncul pesan berhasil;
  - login memakai kata sandi lama ditolak;
  - login memakai kata sandi baru berhasil;
  - log admin mencatat "Mengganti kata sandi user IT Uji".
- Tampilan dicek di layar laptop dan layar HP.

## Yang perlu diketahui

- Penggantian kata sandi oleh admin tidak mengirim email ke pengguna. Admin perlu menyampaikan kata sandi baru secara langsung, bukan lewat grup chat.
- Di layar HP, tabel pengguna perlu digeser ke samping untuk melihat kolom Kata Sandi. Tampilan tabel ini memang sudah begitu sejak sebelumnya.

## Langkah berikutnya

Perubahan ini sudah diajukan untuk ditinjau. Fitur akan aktif di server utama setelah perubahan disetujui dan digabung.
