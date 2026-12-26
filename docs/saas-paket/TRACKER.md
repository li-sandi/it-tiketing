# Tracker — IT Ticketing Debito Terban

Perbarui tiap langkah selesai: centang + bukti (PR/tes/screenshot) +
langkah berikutnya. Jangan centang tanpa bukti.

Scope: sistem internal IT+GA Debito site Terban dulu (koreksi Liandi 15 Des 2026,
`00-KOREKSI-SCOPE.md`). Bukan SaaS general.

- [ ] F0 Rekonsiliasi docs=kode=live sampai 0033, env lengkap, verify-rls tercatat
  - Sebagian: migrasi 0001–0033 bisa di-replay di database lokal kosong (commit 343b6ea).
    Live hanya mencatat 0021–0033 di riwayat migrasi; 0001–0020 dibuat di luar riwayat.
  - Ditemukan policy lama di live di luar migrasi (role `public`); sudah ditutup/dipersempit
    oleh 0035 dan 0037 (lihat F2).
- [ ] F1 Baseline adopsi Terban 1 minggu (sistem vs WA/lisan) — belum mulai
- [ ] F2 Fondasi P0 (branch `claude/project-thread-rd0cen`, belum PR, belum merge)
  - [x] Tutup eskalasi peran: user login bisa jadi admin lewat PostgREST.
        Migrasi 0035, **live 15 Des 2026** (`close_legacy_policy_escalation`).
        Bukti: query live 4 policy lama = 0, trigger penjaga ada, grant tulis `users` = none.
  - [x] Cabut PostgREST langsung (F2-2). Migrasi 0037, **live 15 Des 2026**
        (`lock_postgrest_paths`). Bukti: `supabase/tests/postgrest_lockdown.sql` 31 cek lolos
        di lokal; di live anon tanpa hak tulis, DELETE authenticated hanya `push_subscriptions`,
        `akses_token` tertutup, 0 policy role `public`.
  - [x] Wildcard nomor aset (F2-5): `lib/ilike.ts` + `lib/__tests__/ilike.test.ts`,
        dicek juga lewat PostgREST lokal. Ikut live saat app di-deploy.
  - [x] Rate limit Cek Mandiri + anggaran Gemini, IP tepercaya, P0 publik tidak membuka
        kuota darurat (commit 794033f). Ikut live saat app di-deploy.
  - [ ] Cron SLA + heartbeat/alarm (F2-1): migrasi 0036 + `lib/cron-heartbeat.ts`, lulus
        uji lokal. **Belum live**: butuh 4 secret di Supabase Vault dan deploy app.
  - [ ] Anti-banjir publik Turnstile (F2-3): setengah jadi, disimpan di `git stash`
        lokal laptop ("WIP F2-3 Turnstile"), belum di-commit.
  - [ ] Insiden massal (F2-4): dibangun 23 Des 2026 di PR #15 (banner + "Saya juga terdampak",
        laporan sama digabung otomatis ke tiket induk, kuota darurat per IP). Bukti: 25 laporan
        serentak dari satu IP lolos dan tergabung. **Belum live**: tunggu merge + migrasi 0043.
  - [x] Hitung prioritas tiket user login di server: `POST /api/tiket` (PR #8, live 16 Des 2026).
- [ ] F3 Komentar token publik + kanal notifikasi dipangkas jadi terbukti dibaca
  - Usulan (15 Des 2026, MIko): kabar ke pelapor terutama lewat **DingTalk**. Sekarang
    kabar otomatis hanya lewat email (kalau kontak berisi email). Integrasi DingTalk belum
    dibangun: perlu putusan kanal notifikasi + cara kirim (bot grup/robot webhook atau API
    perusahaan) dan cek biaya dulu.
- [ ] Permintaan MIko 15 Des 2026: antrian di luar jam kerja (tiket hardware ditunda ke jam
      kerja berikutnya, remote tetap langsung). Migrasi 0039 + `lib/antrian-jam-kerja.ts`,
      branch `feat/antrian-luar-jam-kerja`. **Belum live**: tunggu merge, migrasi 0039 harus
      diterapkan sebelum app di-deploy.
- [ ] F4 Kepemilikan/alur putus/fitur dari data: approval bergerak,
      reopen/serah-terima, stok alarm/reservasi, restore drill, QR ruangan
  - Approval, buka ulang, serah-terima, alarm stok: live 16 Des 2026 (PR #11). Restore drill
    lokal lolos (PR #12, `docs/BACKUP.md`). Reservasi stok: PR #14, belum live (migrasi 0042).
- [ ] Password remote tidak disimpan (permintaan MIko 26 Des 2026): isian password
    AnyDesk/UltraViewer dihapus, hanya ID yang disimpan, `lib/crypto.ts` dicabut. Tanpa
    migrasi. Menunggu merge.
- [ ] F5 Super app IT+GA Terban — hanya sesudah F0–F4 terbukti + PRD sendiri

## Dibekukan (menunggu putusan Liandi)

- Fondasi org_id dilepas dari kode 15 Des 2026 (izin MIko): filter `org_id` di
  `lib/data/*`, `lib/settings.ts`, portal publik dan Cek Mandiri dikembalikan, `lib/org.ts`
  dihapus. Migrasi 0034 dipindah ke `masa-depan-saas-general/0034_organizations_foundation.sql`
  sebagai arsip. Bukti: replay lokal 0001–0037 tanpa 0034, 144 tes lolos, `next build`
  dengan env live sukses (sebelumnya gagal `settings.org_id does not exist`), /lapor,
  /panduan, /login, /status 200 dengan data live.

Non-goals sekarang: SaaS general/billing/signup publik, multi-site aktif
di luar kebutuhan Terban, AI chatbot, native app, WA bot resmi, CMDB/ERP,
gamifikasi. Merge hanya instruksi Liandi.
