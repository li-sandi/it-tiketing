# Manifest Paket Claude Code — Debito Terban

Versi koreksi scope 15 Des 2026 (menggantikan paket SaaS general).
12 skill adaptasi khusus proyek di `.claude/skills/`: ai-build-flow,
planning-with-files, constraint-driven-development, ponytail, nextjs-pro,
nextjs-supabase-auth, supabase-pro, supabase-postgres-best-practices,
senior-security, e2e-testing-pro, audit-setelah-build,
audit-visual-tampilan.

Skill `saas-multitenancy` sengaja **tidak** dimasukkan: scope sekarang
internal Terban, bukan multi-tenant jualan. Skill itu tetap tersimpan di
koleksi Paijo untuk masa depan bila versi general diputuskan lagi.
Desain UI/privacy-policy dipasang saat fasenya tiba.

Berkas: CLAUDE.md, README-CARA-PASANG.md, PROMPT-FASE-0.md, TRACKER.md,
.env.example (nama variabel saja), docs/00 koreksi scope, 01 audit+
rancangan, 02 flow+PRD, 03 ERD+fase, 04 audit P0.
