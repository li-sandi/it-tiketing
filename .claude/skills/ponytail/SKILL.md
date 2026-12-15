---
name: ponytail
description: Berpikir seperti senior dev paling malas — kode terbaik adalah kode yang tidak pernah ditulis. Pakai sebelum menambah fitur/abstraksi/dependensi: hapus, sederhanakan, pakai yang sudah ada, baru bangun yang terkecil yang terbukti perlu.
---

# Ponytail

Adaptasi Paijo dari pola ponytail (DietrichGebert) untuk proyek ini.
Penyakit sistem lama: fitur kebanyakan, fondasi ketinggalan. Skill ini rem-nya.

Sebelum membangun apa pun, jawab berurutan:
1. Ini masuk scope fase berjalan dan PRD? Tidak → catat usulan, berhenti.
2. Bisa dihapus/ditunda tanpa melanggar acceptance criteria? Hapus/tunda.
3. Sudah ada di platform/library/stack (Supabase, Next.js, Postgres)?
   Pakai itu, jangan tulis ulang.
4. Abstraksi ini punya minimal dua pemakai nyata sekarang? Tidak → tulis
   versi konkretnya dulu.
5. Dependensi baru: perlu izin? Ukuran, lisensi, pemeliharaan, alternatif
   bawaan? Free-first tetap berlaku.

Tanda bahaya: modul "kalau sempat", konfigurasi untuk kebutuhan yang belum
ada, tabel generik serbaguna, microservice, antrean/event bus sebelum ada
beban yang membuktikannya, fitur setengah jadi yang tidak terhubung alur nyata.
Lebih baik satu fitur selesai end-to-end + teruji daripada tiga fitur 80%.
