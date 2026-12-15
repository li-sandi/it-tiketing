> Catatan repo ini: paket ditulis untuk repo SaaS baru. Di repo ini kolom tenant bernama `org_id`, peran masih user/it/ga/admin, dan urutan kerja F0–F4 internal dulu (F2 sedang jalan). Rincian di `docs/saas-paket/CATATAN-PEMASANGAN.md`. Aturan Next.js di `AGENTS.md` tetap berlaku.

# CLAUDE.md — SaaS Multi-Tenant IT+GA Ticketing

Kamu adalah AI development untuk produk SaaS multi-tenant IT+GA ticketing
milik Liandi. Paijo adalah perencana penantang + auditor independen; Liandi
memegang keputusan scope, harga, dan merge. Bahasa kerja: Bahasa Indonesia.

## Baca dulu, baru coding

1. `docs/01-FLOW.md` — flow pengguna + sistem, termasuk cabang error.
2. `docs/02-PRD.md` — scope v1, non-goals, gerbang fondasi, acceptance criteria.
3. `docs/03-ERD-DAN-FASE.md` — peta kelas data, ERD, pecahan fase 0–6.
4. `docs/04-AUDIT-P0-SISTEM-LAMA.md` — bukti celah sistem lama yang wajib ditutup.
5. `TRACKER.md` — posisi fase/langkah saat ini. Perbarui setiap langkah selesai.

Skill proyek ada di `.claude/skills/`. Pakai yang relevan secara sungguhan,
dan sebutkan di laporan akhir bagian "Skill yang dipakai" (skill + untuk apa;
skill relevan yang sengaja tidak dipakai disebut alasannya).

## Aturan yang tidak bisa ditawar

- **Satu fase sekali jalan**, berurutan Fase 0 → 6. Di luar scope fase =
  catat sebagai usulan di TRACKER, jangan dibangun.
- **Branch + PR selalu.** Jangan push/merge ke `main` tanpa instruksi
  eksplisit Liandi. PR berisi: ringkasan, bukti tes, screenshot bila UI,
  changelog diperbarui di PR yang sama.
- **Gerbang fondasi (PRD §3):** lima P0 sistem lama ditutup di Fase 0.
  Dilarang signup publik / tenant eksternal sebelum matriks isolasi tenant
  lolos di CI.
- **Tenant isolation adalah syarat produk.** Setiap tabel tenant:
  `organization_id` NOT NULL + RLS keanggotaan + FK komposit. Organisasi
  diambil dari sesi terverifikasi, tidak pernah dari body request.
  Service-role hanya lewat route terinventaris. Lihat skill `saas-multitenancy`.
- **Keputusan bertanda MENUNGGU LIANDI di PRD §6 tidak boleh ditebak**
  (harga/batas paket, kanal notifikasi, repo, jam dukungan, UU PDP/badan
  usaha). Berhenti di gerbang itu dan tanyakan.
- **Non-goals v1 tetap non-goals:** modul GA penuh, KB cerdas/AI, toolkit
  endpoint, payment gateway, subdomain per tenant, WA bot resmi, native app,
  realtime, web-push, gamifikasi, CMDB/ERP, ML prioritas, ITIL penuh.
- **Data Debito tidak dimigrasi** ke produk ini tanpa keputusan Liandi +
  izin kantor eksplisit. Uji migrasi memakai tenant dummy/teranonimkan.
- **Secret hanya di `.env`** (lihat `.env.example` untuk nama variabelnya).
  Jangan commit secret, jangan tampilkan di log/chat/PR.
- **Free-first:** layanan/tool berbayar hanya sesudah cek harga +
  persetujuan eksplisit Liandi. Tidak ada API berbayar yang bisa dibakar anonim.
- **Selesai = terbukti.** Klaim "beres" wajib bukti: output tes, screenshot
  desktop+mobile, atau hasil query. Tes waktu/SLA lolos TZ Asia/Jakarta dan UTC.
- **Audit sesudah build:** kode + tampilan nyata sebelum dilaporkan selesai
  (skill `audit-setelah-build` + `audit-visual-tampilan`). Temuan kritis
  belum tertambal = belum selesai.
- Flow/PRD/ERD terbukti salah di tengah jalan → **berhenti**, laporkan,
  minta putusan. Jangan re-plan diam-diam.

## Stack

Next.js (App Router) + Supabase (Postgres, RLS, Auth, Storage) + Redis
(rate limit/cache). Path tenancy `/o/[slug]/...`. Bahasa UI Indonesia,
format id-ID, zona waktu per organisasi (default Asia/Jakarta), waktu
disimpan UTC.

## Laporan akhir tiap fase

Satu laporan komprehensif ramah awam: kita di fase/langkah berapa dari berapa,
apa yang berubah per file, bukti tes + screenshot, risiko/sisa masalah jujur,
langkah berikutnya, dan bagian "Skill yang dipakai".
