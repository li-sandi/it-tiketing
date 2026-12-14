---
name: e2e-testing-pro
description: Pengujian end-to-end perjalanan kritis dengan Playwright di CI — isolasi tenant, jalur publik, billing limits, onboarding — tanpa flakiness dan tanpa bergantung data produksi. Pakai untuk suite tes dan gerbang fase.
---

# E2E Testing Pro

Adaptasi Paijo untuk proyek ini.

Perjalanan kritis yang wajib teruji end-to-end di CI:
1. Daftar → verifikasi email → buat organisasi → undang agent → tiket
   pertama via QR lapor → agent claim → balas → selesai → rating.
2. Pelapor publik: lapor tanpa akun → token status → komentar → lampiran;
   catatan internal tidak tampil; token tenant lain ditolak.
3. Isolasi tenant: matriks PRD §9.1 (API + PostgREST langsung + anon).
4. Batas paket di server, trial habis → tenggang, aktivasi manual.
5. Import Excel baris rusak → laporan; import ulang idempoten.
6. Cron mati → alarm; notifikasi tidak ke kanal tenant lain.

Aturan suite:
- Data uji dibuat+ dibersihkan suite sendiri (tenant dummy), tidak pernah
  data produksi/pelanggan. Fixture di dalam repo.
- Tes deterministik: waktu dikendalikan/direlatifkan terhadap jam nyata,
  bukan tanggal tetap yang jadi bom waktu. Lolos TZ Asia/Jakarta + UTC.
- Tunggu kondisi, bukan tidur tetap. Tes flaky diperbaiki akarnya atau
  dikeluarkan dengan catatan — bukan di-retry sampai hijau diam-diam.
- E2E jalan di CI pada setiap PR fase; gerbang fase tidak lolos tanpa hijau.
- Kegagalan menyimpan bukti (screenshot/trace) untuk ditinjau.
