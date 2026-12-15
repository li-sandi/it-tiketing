# Catatan pemasangan paket

Scope berlaku: **sistem internal IT+GA Debito site Terban dulu**, bukan SaaS general
(koreksi Liandi 15 Des 2026, `00-KOREKSI-SCOPE.md`). Roadmap F0–F4 internal; F5 super app
hanya sesudah F0–F4 terbukti dan punya PRD sendiri.

Yang terpasang (paket `paket-claude-code-debito-terban.zip`, 15 Des 2026):

- `CLAUDE.md` di root, dengan path dokumen disesuaikan ke `docs/saas-paket/` dan
  bagian "Status repo ini".
- 12 skill di `.claude/skills/`. Skill `saas-multitenancy` dari paket lama dihapus.
- `docs/saas-paket/00–04`, `TRACKER.md`, `MANIFEST.md`, `PROMPT-FASE-0.md`,
  `README-CARA-PASANG.md`.
- `.env.example` repo tidak ditimpa (lebih lengkap); nama `TURNSTILE_SITE_KEY` dan
  `TURNSTILE_SECRET_KEY` sudah ada di sana tanpa nilai.

Bahan masa depan, **bukan instruksi kerja**:

- `docs/saas-paket/masa-depan-saas-general/` — paket SaaS general 14 Des 2026 (flow, PRD,
  ERD, tracker lama).
- `docs/SAAS_MULTI_TENANT.md` — rencana multi-tenant 7 langkah.

Status kode yang terlanjur dibuat untuk arah SaaS: lihat bagian "Dibekukan" di
`TRACKER.md`.
