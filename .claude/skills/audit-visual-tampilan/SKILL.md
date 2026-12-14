---
name: audit-visual-tampilan
description: Audit tampilan wajib visual nyata — screenshot desktop dan mobile benar-benar diambil dan dilihat, semua panel dari atas sampai bawah — untuk setiap perubahan UI dan audit menyeluruh. Budaya kerja Liandi.
---

# Audit Visual Tampilan

Verifikasi kode saja tidak cukup untuk mengklaim tampilan beres.

- Ambil screenshot nyata halaman yang berubah: desktop dan mobile ±390px,
  semua panel/bagian dari atas sampai bawah, termasuk status kosong,
  loading, error, dan data panjang/ramai.
- Lihat screenshot-nya (bukan hanya mengambil): hierarki, kepadatan,
  keterbacaan, kontras, overflow horizontal, tombol terpotong, panel basi,
  angka yang tidak selaras antar bagian.
- Halaman wajib proyek ini: daftar/masuk, onboarding, lapor publik, status
  token, antrian, detail tiket, dashboard, pengaturan, billing, harga.
  Pelapor publik mayoritas dari HP — halaman lapor/status mobile adalah
  yang paling menentukan.
- Temuan tampilan dirujuk ke bukti visual (screenshot + lokasi), diperbaiki,
  lalu screenshot ulang sesudah perbaikan.
- Bila screenshot tidak bisa diambil, nyatakan batasnya eksplisit dan jangan
  klaim tampilan terverifikasi.
- Pembaruan data di dashboard/antrian bersifat parsial per bagian yang
  berubah, bukan refresh satu halaman yang mengedipkan semuanya.
