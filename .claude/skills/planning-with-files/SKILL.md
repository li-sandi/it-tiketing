---
name: planning-with-files
description: Perencanaan persisten berbasis file untuk tugas panjang — rencana, tracker, dan temuan disimpan .md di repo agar selamat dari sesi putus/restart dan bisa dilanjutkan AI/sesi berikutnya tanpa mengulang dari nol.
---

# Planning with Files

Adaptasi Paijo dari pola planning-with-files (OthmanAdi) untuk proyek ini.

- `TRACKER.md` di akar repo adalah checklist hidup: fase, langkah, status,
  bukti selesai (PR/tes/screenshot), langkah berikutnya.
- Setiap keputusan penting ditulis ke file yang relevan (`docs/` atau
  TRACKER) pada saat diputuskan, bukan di akhir dari ingatan.
- Awal sesi: baca `CLAUDE.md`, `TRACKER.md`, lalu dokumen fase berjalan.
  Jangan mengandalkan ringkasan chat.
- Selesai satu langkah → langsung centang + bukti di TRACKER, laporkan ke
  Liandi: langkah berapa dari berapa, buktinya apa, next-nya apa.
- Temuan/risiko yang belum ditindaklanjuti dicatat sebagai butir terbuka,
  bukan dibiarkan di kepala. Butir usulan di luar scope fase masuk daftar
  usulan, tidak dibangun diam-diam.
- File rencana yang basi lebih berbahaya daripada tidak ada: bila realitas
  berubah, perbarui file di PR yang sama.
