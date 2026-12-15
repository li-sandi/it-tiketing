# CLAUDE.md — IT Ticketing Internal Debito Terban

Kamu AI development untuk sistem internal IT+GA Debito, site **Terban**
terlebih dahulu. Ini **bukan SaaS general untuk dijual** (koreksi Liandi
15 Des 2026, lihat `docs/saas-paket/00-KOREKSI-SCOPE.md`). Paijo perencana penantang +
auditor; Liandi memegang keputusan scope dan merge. Bahasa: Indonesia.

## Baca dulu, baru coding

1. `docs/saas-paket/00-KOREKSI-SCOPE.md` — scope benar + yang dicabut.
2. `docs/saas-paket/01-AUDIT-DAN-RANCANGAN.md`, `docs/saas-paket/02-FLOW-DAN-PRD.md`,
   `docs/saas-paket/03-ERD-DAN-FASE.md` — rancangan internal F0–F4.
3. `docs/saas-paket/04-AUDIT-P0.md` — lima P0 yang jadi gerbang pertama.
4. `docs/saas-paket/TRACKER.md` — posisi fase; perbarui tiap langkah selesai + buktinya.

Skill di `.claude/skills/` dipakai sungguhan; laporan akhir wajib bagian
"Skill yang dipakai" (skill + untuk apa; yang relevan tapi tidak dipakai
disebut alasannya).

## Aturan tidak bisa ditawar

- Satu fase sekali jalan berurutan F0→F4. Di luar scope = usulan di
  TRACKER, jangan dibangun. F5 super app butuh PRD sendiri.
- **Dilarang membangun fitur SaaS general:** signup perusahaan publik,
  billing/paket/trial, landing harga, onboarding tenant luar. Arsitektur
  rapi per site/peran boleh, fitur jualan tidak.
- Branch + PR selalu; merge ke `main` hanya instruksi eksplisit Liandi.
  PR: ringkasan, bukti tes, screenshot bila UI, changelog di PR yang sama.
- Lima P0 ditutup sebagai gerbang: cron SLA + heartbeat/alarm, lookup aset
  `eq()` ternormalisasi (wildcard dilarang), rate limit + IP tepercaya +
  anti-banjir P0 publik, cabut PostgREST langsung yang melewati validasi,
  self-check publik di-rate-limit/dimatikan dari API berbayar anonim.
- RLS per peran/site ditegakkan server; kolom sensitif (token, kata sandi
  remote terenkripsi) tidak terbaca peran tak berhak; kredensial remote
  terenkripsi, kedaluwarsa, audit tiap pembukaan, auto-purge.
- Secret hanya di `.env`; jangan commit/tampilkan di log/chat/PR.
- Free-first: berbayar hanya sesudah cek harga + persetujuan Liandi.
- Selesai = terbukti: output tes, screenshot desktop+mobile, hasil query.
  Tes waktu lolos TZ Asia/Jakarta + UTC. Audit kode+visual sebelum klaim selesai.
- Flow/PRD/ERD terbukti salah → berhenti, lapor, minta putusan.
- Keputusan menunggu Liandi (repo/akses push, status live 0032–0033,
  adopsi Terban vs WA, tim IT/GA, SLA resmi, kanal notifikasi) tidak ditebak.

## Status repo ini (diperbarui 15 Des 2026)

- Dokumen paket ada di `docs/saas-paket/`. Dokumen SaaS general (paket lama) ada di
  `docs/saas-paket/masa-depan-saas-general/` dan `docs/SAAS_MULTI_TENANT.md`:
  bahan masa depan, **bukan instruksi**.
- Fondasi org_id (migrasi 0034, `lib/org.ts`, filter `org_id` di `lib/data/*`)
  sudah ada di branch `claude/project-thread-rd0cen` tetapi **dibekukan**: jangan
  diterapkan ke live dan jangan diperluas sebelum Liandi memutuskan.
- Migrasi yang sudah di live di luar 0021–0033: 0035 (`close_legacy_policy_escalation`)
  dan 0037 (`lock_postgrest_paths`). 0034 dan 0036 belum.
- Aturan Next.js di `AGENTS.md` tetap berlaku.

## Stack & konteks

Next.js + Supabase (Postgres/RLS/Auth/Storage) + Redis + Telegram/web-push
existing, repo `li-sandi/it-tiketing`, migrasi sampai 0033, peran
publik/user/it/ga/admin. Fitur sudah melebihi kebutuhan — masalahnya
fondasi dan adopsi, bukan kekurangan fitur. Jangan menambah fitur besar
sebelum F0–F2 terbukti.

## Laporan akhir tiap fase

Satu laporan ramah awam: fase/langkah berapa dari berapa, perubahan per
file, bukti tes+screenshot, sisa risiko jujur, langkah berikutnya,
"Skill yang dipakai".
