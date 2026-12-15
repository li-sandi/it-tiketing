# Rencana F2: fondasi yang bisa dipercaya

Status: disetujui MIko 14 Des 2026. F2-1 dikerjakan di migrasi 0036 (uji lokal lulus, belum diterapkan ke live). Celah peran dari cek live ditutup di migrasi 0035 (sudah di live). F2-2 dikerjakan di migrasi 0037 + `supabase/tests/postgrest_lockdown.sql` (uji lokal lulus, sudah di live 15 Des 2026). F2-5 selesai: `lib/ilike.ts` + `lib/__tests__/ilike.test.ts`, dicek juga lewat PostgREST lokal.

Scope sejak 15 Des 2026: internal Debito Terban (`docs/saas-paket/00-KOREKSI-SCOPE.md`). F2 tetap berlaku. Deploy F2 tidak boleh menunggu atau menyertakan migrasi 0034 (dibekukan).

Multi-tenant (S1) dijeda di titik aman: migrasi 0034 dan bagian pertama langkah 2 ada di branch yang sama, belum diterapkan ke live. Kalau F2 di-merge duluan ke `main`, branch PR F2 dibuat dari `main` agar tidak membawa kode multi-tenant.

## Status P0 saat ini

| P0 | Status | Bukti |
|----|--------|-------|
| Cron SLA | Mati | Semua run workflow `sla-check` gagal di baris pengecekan `CRON_BASE_URL` (variabel repo belum di-set). Jadwal `*/5` di GitHub kenyataannya jalan sekitar tiap 10 jam. Tidak ada heartbeat. |
| Wildcard `ilike` nomor aset | Tertutup | 6 lokasi lookup memakai escape `%`/`_`. Belum ada tes regresi. |
| Banjir P0 publik | Sebagian | Kuota umum per IP + batas klaim P0 per IP + IP dari proxy tepercaya (commit 794033f). Belum ada Turnstile dan mode insiden massal. |
| Rate limit Cek Mandiri | Tertutup | Commit 794033f, ada tes. |
| PostgREST melewati validasi | Sebagian | Di migrasi, role `authenticated` tidak punya INSERT/UPDATE ke `tickets`. Tapi `akses_token` masih bisa dibaca semua user login (termasuk GA), dan `authenticated` punya DELETE/TRUNCATE di `tickets`. Kondisi live belum diverifikasi. |

## Pecahan PR

Setiap PR kecil, punya tes pembukti, dan bisa di-merge sendiri.

### PR F2-1: Cron SLA otoritatif + heartbeat + alarm

Langkah deploy (urut):
1. Deploy app yang memuat `lib/cron-heartbeat.ts` dan pastikan env `CRON_SECRET` terisi di hosting.
2. Isi Supabase Vault (Dashboard > Project Settings > Vault): `cron_base_url`, `cron_secret`, `telegram_bot_token`, `telegram_alarm_chat_id`.
3. Terapkan migrasi 0036 ke live. Tanpa langkah 1, alarm menyala 10 menit kemudian karena tabel heartbeat belum ditulis.
4. Cek `select * from public.cron_heartbeats` dan `cron.job_run_details` beberapa menit kemudian.

- Pemicu utama pindah ke database: `pg_cron` + `pg_net` di Supabase (gratis) memanggil `/api/cron/sla-check` tiap menit dan `/api/cron/auto-close` tiap 15 menit. `CRON_SECRET` disimpan di Supabase Vault, bukan di SQL.
- Tabel `cron_heartbeats (job, terakhir_ok, terakhir_error)` diperbarui oleh endpoint di akhir run yang sukses.
- Job `pg_cron` kedua tiap 5 menit: kalau `sla-check` tidak sukses lebih dari 10 menit, kirim alarm langsung ke Telegram lewat `pg_net` (token bot dari Vault). Alarm tetap jalan walau app mati.
- Workflow GitHub `sla-check` dijadikan cadangan manual (`workflow_dispatch` saja), supaya tidak ada dua pemicu.
- Tes: unit test endpoint menulis heartbeat; uji di Supabase lokal bahwa job terdaftar dan alarm terkirim saat heartbeat basi (Telegram di-mock lewat URL lokal).
- Risiko: perlu extension `pg_cron` dan `pg_net` di live, serta secret di Vault (diisi pemilik lewat dashboard, tidak lewat chat).

### PR F2-2: Kunci jalur PostgREST

- Migrasi: cabut `DELETE`, `TRUNCATE` dari `authenticated` dan `anon` di tabel bisnis yang tidak butuh. Cabut SELECT kolom `tickets.akses_token` dari `authenticated` (semua pemakaian di kode lewat service role).
- Audit semua policy INSERT/UPDATE (`attachments`, `remote_credentials`, `ticket_comments`, `ticket_events`, `knowledge_articles`) terhadap validasi di route: yang bisa dilewati lewat PostgREST langsung dicabut atau diperketat `with check`.
- Tes: skrip SQL di Supabase lokal yang login sebagai user/GA/IT lalu mencoba baca `akses_token`, insert tiket P0, dan delete. Semua harus ditolak. Jalankan di CI bersama `db reset`.
- Risiko: fitur yang diam-diam memakai client user untuk menulis akan gagal. Mitigasi: grep pemakaian client user, plus E2E sebelum merge.

Catatan F2-2:
- 0037 tidak bergantung pada 0034/0036 dan bisa diterapkan ke live sendiri.
- Celah tersisa: user login masih bisa mengisi `prioritas` sendiri saat membuat tiket lewat `TicketForm` (prioritas dihitung di browser). Di live belum ada akun berperan `user`, jadi risikonya kecil sekarang; perbaikannya memindah hitung prioritas ke server, dijadwalkan bersama F2-4.
- Halaman yang membaca lewat client user diuji lewat tes SQL, belum lewat E2E login.

### PR F2-3: Anti-banjir publik (Turnstile)

- Cloudflare Turnstile (gratis) di `/lapor` dan balasan `/status/[token]`, diverifikasi di server. Kalau kunci tidak di-set, form tetap jalan (mode dev) dan ada peringatan di log.
- Tes: route menolak token Turnstile tidak valid; lolos saat valid (verifikasi di-mock).
- Butuh dari pemilik: akun Cloudflare + site key/secret key (gratis).

### PR F2-4: Mode insiden massal

- IT/admin bisa menyatakan insiden aktif untuk site + kategori (memakai tiket induk yang sudah ada sebagai insiden).
- `/lapor` menampilkan banner "gangguan sedang ditangani" untuk site tersebut. Laporan baru yang cocok otomatis jadi tiket anak dari induk (fitur merge yang sudah ada), tanpa memicu P0 baru dan tanpa kena rate limit.
- Tes: laporan saat insiden aktif menjadi anak induk; tidak ada notifikasi P0 kedua.

### PR F2-5: Tes regresi ilike

- Tes yang memastikan `%`, `_`, dan `\` di nomor aset tidak mencocokkan aset lain di keenam lokasi.

## Urutan dan perkiraan

F2-1 (paling mendesak, SLA tidak jalan) → F2-2 → F2-5 → F2-3 → F2-4. Perkiraan kasar 1 sampai 2 minggu untuk 1 developer.

## Yang dibutuhkan dari pemilik

1. Persetujuan rencana ini.
2. Izin cek read-only ke database live (grant dan policy `tickets`, extension terpasang, riwayat migrasi), untuk memastikan status di tabel atas sama dengan live.
3. Untuk F2-1 saat deploy: mengisi `CRON_SECRET` dan token bot Telegram ke Supabase Vault lewat dashboard.
4. Untuk F2-3: akun Cloudflare Turnstile (gratis).
