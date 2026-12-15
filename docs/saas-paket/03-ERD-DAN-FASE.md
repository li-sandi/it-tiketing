# ERD (kondisi kini + usulan minimal) & Pecahan Fase

## ERD kondisi kini (disimpulkan dari docs + migrasi 0001–0033)

Entitas inti yang sudah ada — **tidak dirombak**:
- `sites` (Debito Jogja aktif 400 user; Sleman nonaktif) ← `users` (peran user/it/ga/admin), `tickets`
- `categories` (grup 2 langkah, `stock_kode`, tipe internal) ← `tickets`
- `tickets` (status, prioritas P0–P3, SLA respon/resolusi, pause, token publik, approval_status, estimasi_pengadaan, merge induk-anak) → `ticket_events`, `ticket_comments` (0032, internal vs publik), `attachments` (termasuk `foto_remote`), rating
- `assets` (nomor aset, RAM, ID AnyDesk/UV statis) ← `tickets` (penautan otomatis)
- `inventory_stocks` + `stock_movements` (RAM/headset/mouse/kabel power/charger/keyboard/baterai-fan)
- `knowledge_articles` (Wiki SOP, FTS) ← promosi dari solusi tiket
- `settings` (feature flags, hari libur, rate limit, weekly report), `admin_audit_logs` (0031)
- `push_subscriptions`, `notification_logs`, notifikasi in-app (0032), tautan Telegram, `it_schedule` + `schedule_reminder_deliveries` (Sleman, nonaktif)

## Usulan perubahan data (minimal, hanya bila fase terkait disetujui)

1. **Heartbeat cron** (F2): tabel/log sederhana `cron_heartbeats` (job, terakhir_sukses_pada, durasi, hasil) agar alarm keterlambatan dan kejujuran laporan SLA punya bukti. Alternatif tanpa tabel baru: manfaatkan `notification_logs` — diputuskan saat implementasi, pilih yang lebih sederhana.
2. **Insiden massal** (F2): kemungkinan cukup memakai merge tiket + flag/banner di `settings`; tabel insiden baru hanya bila data F1 membuktikan perlu.
3. **Metrik adopsi** (F1): utamakan query/laporan dari data yang sudah ada (`tickets`, rating, log Cek Mandiri bila ada); tabel metrik baru hanya bila sumbernya belum tercatat.
4. **Komentar token publik** (F3): utamakan jalur API token di atas `ticket_comments` yang ada; jangan buat tabel komentar kedua.

Prinsip migrasi: aditif, bernomor lanjut dari `0034`, status live dicatat di README+CHANGELOG pada PR yang sama, RLS diverifikasi, tidak ada migrasi yang hanya hidup di kode.

## Pecahan fase & verifikasi

| Fase | Deliverable | Verifikasi sebelum lanjut |
|---|---|---|
| F0 Rekonsiliasi | Docs/env/versi sinkron sampai 0033, status live tercatat | Setup dari dokumen oleh pembaca segar; verify-rls tercatat |
| F1 Adopsi | Baseline angka 1 minggu | Angka tertulis; keputusan prioritas F4 dirujuk ke angka |
| F2 Cron + insiden massal | Satu pemicu otoritatif, alarm gagal, rate limit adil, banner insiden | Simulasi cron mati → alarm; simulasi laporan serentak satu IP |
| F3 Token publik + kanal | Komentar/kabar via token, 2 kanal terbukti | Uji pelapor tanpa akun end-to-end; bukti terkirim tiap kanal |
| F4 Kepemilikan + fitur data | Prosedur secret/restore, keputusan repo/on-prem, fitur kecil terpilih | Restore drill lolos; tidak ada secret yatim |

Aturan main tiap fase: branch + PR, tes unit/E2E relevan hijau (setelah izin menjalankan kode), changelog diperbarui di PR yang sama, merge hanya atas instruksi Liandi, satu laporan komprehensif di akhir gelombang. Bila flow/PRD/ERD terbukti salah di tengah jalan: berhenti dan minta putusan, jangan re-plan diam-diam.
