# Catatan pemasangan paket skill

Paket ini dipasang ke repo yang sudah ada (`li-sandi/it-tiketing`), bukan ke repo
SaaS baru seperti yang diasumsikan README paket. Skill di `.claude/skills/` dipakai
sebagai pagar kerja F2 (lihat `docs/F2_FONDASI.md`).

Yang tidak dipasang apa adanya:

- `CLAUDE.md` paket dipasang di root atas OK MIko (15 Des 2026), dengan catatan pembuka soal perbedaan di bawah.
- `.env.example` paket. Repo sudah punya versi yang lebih lengkap; hanya nama
  `TURNSTILE_SITE_KEY` dan `TURNSTILE_SECRET_KEY` yang ditambahkan (tanpa nilai).

Perbedaan paket dengan kondisi repo sekarang:

| Paket | Repo sekarang |
|---|---|
| Repo baru bersih, data Debito tidak dimigrasi | Repo existing; Debito jadi org default `debito-jogja` |
| Kolom `organization_id` | Kolom `org_id` (migrasi 0034, belum di live) |
| URL `/o/[slug]/...` | Belum ada routing org; org default via `DEFAULT_ORG_ID` |
| Peran owner/admin/agent/requester | Peran user/it/ga/admin |
| Fase 0–6 (Fase 0 = P0 + kerangka tenant) | F0–F4 internal dulu, lalu S1–S4 SaaS |

Keputusan repo baru vs lanjut repo ini masih tercatat "MENUNGGU LIANDI" di PRD §6.
