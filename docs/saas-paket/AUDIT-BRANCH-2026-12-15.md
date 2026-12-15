# Audit branch `claude/project-thread-rd0cen` terhadap `main`

Tanggal: 15 Des 2026. `main` = `f700dd3`, branch berisi `main` utuh (tidak ada konflik
riwayat). Belum ada PR, belum merge. Scope berlaku: internal Debito Terban.

## Commit (lama ke baru)

| Commit | Isi | Status scope Terban |
|---|---|---|
| 92bdc22 | Snapshot kerja lokal yang belum di-commit sebelumnya (120 file: komentar dua arah, notifikasi, pencarian, profil, panduan) | Berguna, tetapi **belum pernah direview** sebagai satu perubahan |
| 794033f | Pengerasan portal publik: kuota P0 publik, rate limit + anggaran Gemini Cek Mandiri, IP tepercaya, security header | P0, tetap |
| f55ee2c | Migrasi 0034 fondasi organisasi + `docs/SAAS_MULTI_TENANT.md` | **Dibekukan** |
| 343b6ea | Migrasi 0024 dan 0030 bisa di-replay di database kosong; config Supabase lokal | F0, tetap |
| 43a94d5 | Catatan dokumen | - |
| 3bfa86c | Data layer, settings, portal publik, Cek Mandiri difilter `org_id` | **Dibekukan**, dan membuat app butuh 0034 |
| 02cb666 | Rencana F2 | Tetap |
| 0a64bb8, 790e574, 35b3273 | Paket skill SaaS lama, nama env Turnstile, CLAUDE.md lama | Diganti paket Terban (commit ini) |
| c332cd2 | Migrasi 0035 tutup eskalasi peran | P0, **live** |
| e6d020a | F2-1 cron SLA pg_cron + heartbeat + alarm (migrasi 0036) | P0, belum live |
| 963e3de, 15fd035 | F2-2 kunci PostgREST (migrasi 0037) + tes per peran + job CI `database` | P0, **live** |
| 323cc84, 8fd092e | F2-5 helper escape ILIKE + tes regresi | P0, ikut deploy app |

Total diff ke `main`: 181 file, +15.516 / −1.811 baris (sebelum commit koreksi scope).

## Migrasi di live (bukti: `list_migrations` + query live 15 Des 2026)

Riwayat live: 0021–0026, lima migrasi bernama (setara 0027–0031), 0032, 0033, lalu:

- `20261215002936 close_legacy_policy_escalation` = **0035**. Query: 4 policy lama = 0,
  trigger `trg_guard_users_peran_change` ada, grant INSERT/UPDATE `users` untuk anon/authenticated = none.
- `20261215004932 lock_postgrest_paths` = **0037**. Query: hak tulis anon = 0, DELETE/TRUNCATE
  authenticated hanya `push_subscriptions`, SELECT `tickets.akses_token` untuk klien = 0,
  policy role `public` = 0; sebagai anon `sites` dan `it_schedule` terbaca 0 baris.
- **0034 tidak di live**: tabel `organizations` tidak ada, kolom `tickets.org_id` tidak ada.
- **0036 tidak di live**: tabel `cron_heartbeats` tidak ada, extension `pg_cron` belum terpasang
  (tersedia, versi 1.6.4).
- 0001–0020 tidak tercatat di riwayat live (dibuat di luar riwayat migrasi).

## Tes (dijalankan di laptop 15 Des 2026, tanpa perubahan Turnstile yang di-stash)

- `npx vitest run`: 27 file, 146 tes lolos.
- `npx tsc --noEmit`: bersih.
- `npx eslint app lib components`: 0 error, 2 warning lama (`AssetClient.tsx:318`, `AppShell.tsx:418`).
- `next build` dengan env Supabase lokal: sukses.
- `supabase/tests/postgrest_lockdown.sql` di Supabase lokal (semua migrasi 0001–0037): 31 cek lolos.
- Job CI `database` belum pernah jalan (CI hanya jalan untuk PR atau push ke `main`).
- Belum ada E2E login (antrian, detail tiket, ambil tiket) terhadap live sesudah 0037.

## Risiko merge

1. **Kode branch butuh 0034.** Sejak 3bfa86c, query di `lib/data/*`, `lib/settings.ts`, portal
   publik dan Cek Mandiri memfilter `org_id`. Karena 0034 dibekukan dan tidak di live, merge
   lalu deploy branch ini apa adanya akan memecah produksi
   (`column settings.org_id does not exist`, sudah terbukti saat build ke env live 14 Des).
2. **92bdc22 belum direview.** 120 file kerja lokal lama masuk satu commit. Perlu dipastikan
   apakah versi ini yang sedang jalan di produksi atau lebih baru.
3. **Penomoran migrasi.** Live mencatat 0035/0037 dengan versi timestamp, jadi `supabase db push`
   akan menganggap 0034–0037 belum jalan. 0035 dan 0037 aman diulang (idempoten), tetapi 0034
   akan ikut terterapkan kalau push dipakai. Terapkan migrasi satu per satu, jangan `db push`.
4. **0036 butuh Vault.** Tanpa 4 secret (`cron_base_url`, `cron_secret`, `telegram_bot_token`,
   `telegram_alarm_chat_id`) job jalan tetapi tidak memanggil apa pun. Kalau app belum
   menulis heartbeat, alarm menyala 10 menit sesudah migrasi.
5. **Turnstile setengah jadi** ada di `git stash` laptop, tidak ikut branch.

**Update 15 Des 2026:** risiko 1 sudah ditutup. Ketergantungan `org_id` dilepas dari kode dan 0034 diarsipkan; `next build` dengan env live sukses.

Rekomendasi sebelum PR: keluarkan ketergantungan `org_id` dari kode (lihat usulan F2 berikutnya),
lalu buka PR kecil per bagian supaya bisa direview.
