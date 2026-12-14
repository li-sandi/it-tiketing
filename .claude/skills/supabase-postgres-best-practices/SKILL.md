---
name: supabase-postgres-best-practices
description: Praktik Postgres yang benar dan cepat — indeks mengikuti query operasional, paginasi, transaksi, constraint sebagai penegak aturan, dan pengukuran sebelum optimasi. Pakai untuk skema/query/laporan.
---

# Postgres Best Practices

Adaptasi Paijo untuk proyek ini.

- Aturan bisnis yang bisa ditegakkan DB, tegakkan di DB: NOT NULL, unik
  komposit per organisasi, FK komposit, check constraint status/prioritas,
  unik dedup notifikasi. Validasi aplikasi adalah lapis kedua, bukan satu-satunya.
- Indeks mengikuti query operasional nyata: antrian (org, status, prioritas,
  tenggat), tiket per aset, cron SLA (status, tenggat), pencarian per org.
  Indeks tanpa query pemakai = beban tulis tanpa guna.
- Paginasi semua daftar (antrian, riwayat, audit, ekspor berbatas).
  Cron memproses per tenant dengan filter tenggat + paginasi, bukan memuat
  semua tiket ke memori dalam loop sekuensial.
- Transaksi untuk mutasi majemuk (claim tiket + event + outbox notifikasi;
  aktivasi langganan + audit). Kegagalan sebagian tidak boleh meninggalkan
  status setengah jadi.
- Waktu UTC di DB; jam kerja/hari libur/zona waktu organisasi diterapkan di
  perhitungan SLA. Tes perhitungan waktu di TZ Asia/Jakarta dan UTC.
- Ukur dulu baru optimasi: EXPLAIN untuk query berat, data uji realistis
  (ribuan tiket/tenant), catat angka sebelum/sesudah di PR.
- Laporan/dashboard membaca sumber yang sama dengan antrian; agregasi di DB,
  bukan menarik semua baris ke aplikasi untuk dihitung.
