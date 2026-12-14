# Manifest Paket Claude Code — SaaS Tiketing

Disusun Paijo 14 Des 2026 malam. Isi paket adalah adaptasi tertulis khusus
proyek ini (bukan salinan verbatim skill upstream), agar ringkas, relevan,
dan bebas masalah lisensi skill impor yang tidak tercatat. Nama skill
mengikuti koleksi skill Paijo agar laporan "Skill yang dipakai" konsisten
antara Claude Code dan Paijo.

## 13 skill di `.claude/skills/`

| Skill | Untuk apa di proyek ini | Asal |
|---|---|---|
| `saas-multitenancy` | Isolasi tenant, billing, siklus hidup tenant | **Baru**, ditulis Paijo dari PRD + audit penantang (celah koleksi lama) |
| `ai-build-flow` | Alur baku Liandi: 2 AI, flow/PRD/ERD/fase | Budaya Liandi 6 Des 2026 |
| `planning-with-files` | Tracker persisten antar sesi | Adaptasi pola OthmanAdi |
| `constraint-driven-development` | Gerbang kualitas tertulis | Adaptasi katalog skill Paijo |
| `ponytail` | Rem anti over-engineering | Adaptasi pola DietrichGebert |
| `nextjs-pro` | App Router, route handler, caching | Adaptasi katalog skill Paijo |
| `nextjs-supabase-auth` | Auth, sesi, undangan, peran | Adaptasi katalog skill Paijo |
| `supabase-pro` | RLS, migrasi, storage, RPC | Adaptasi + pelajaran produksi MyKeuGuech |
| `supabase-postgres-best-practices` | Constraint, indeks, paginasi, transaksi | Adaptasi katalog skill Paijo |
| `senior-security` | Threat model permukaan publik/tenant | Adaptasi katalog skill Paijo |
| `e2e-testing-pro` | Matriks isolasi + perjalanan kritis di CI | Adaptasi katalog skill Paijo |
| `audit-setelah-build` | Audit wajib sebelum klaim selesai | Budaya Liandi 9 Des 2026 |
| `audit-visual-tampilan` | Screenshot desktop+mobile nyata | Budaya Liandi 10 Des 2026 |

Sengaja tidak dimasukkan sekarang (pasang saat fasenya tiba, lewat Paijo):
desain UI (`impeccable`, `frontend-design`, `data-dashboard`) untuk Fase 2–3/5,
`privacy-policy` untuk Fase 5, `it-operations`/`diagram-design` bila perlu.
Alasan: terlalu banyak skill membuat agent bingung memilih dan membakar konteks.

## Berkas lain

`CLAUDE.md` (aturan proyek), `README-CARA-PASANG.md` (5 langkah awam),
`PROMPT-FASE-0.md` (pesan pertama), `TRACKER.md` (checklist fase),
`.env.example` (nama variabel saja, tanpa nilai), `docs/01–04`
(flow, PRD, ERD+fase, audit P0 sistem lama).
