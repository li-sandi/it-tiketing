# Cara Pasang Paket Claude Code — Debito Terban (Internal)

Versi koreksi 15 Des 2026: ini paket **internal Debito Terban**, bukan SaaS
general. Paket lama `paket-claude-code-saas-tiketing.zip` jangan dipakai.

## 5 langkah

1. Siapkan repo kerja. Usulan: lanjut repo existing `li-sandi/it-tiketing`
   (sistemnya sudah jalan untuk Debito) — pastikan akun yang dipakai
   Claude/Liandi punya akses push, dan kerja selalu di branch.
2. Salin **isi** paket ini ke akar repo: `CLAUDE.md`, folder `.claude/`,
   `docs/`, `TRACKER.md`, `PROMPT-FASE-0.md`, `.env.example`.
   Folder `.claude` diawali titik — di Windows aktifkan "Hidden items".
   Bila repo sudah punya `CLAUDE.md`/`docs/`, timpa/gabung dengan sadar,
   jangan sampai dokumen lama yang bertentangan scope tertinggal.
3. Commit + push di branch khusus (mis. `docs/paket-claude-terban`),
   buat PR untuk ditinjau Liandi.
4. Buka Claude Code di folder repo, tempel isi `PROMPT-FASE-0.md` sebagai
   pesan pertama. Claude membaca aturan + dokumen + skill otomatis,
   menyusun rencana F0, dan berhenti minta persetujuan sebelum coding.
5. Secret tidak lewat chat: salin `.env.example` jadi `.env`, isi di file
   itu saja, pastikan `.env` ada di `.gitignore`.

## Isi paket

`CLAUDE.md`, 12 skill di `.claude/skills/`, `docs/00–04` (koreksi scope,
audit+rancangan, flow+PRD, ERD+fase, audit P0), `TRACKER.md`,
`PROMPT-FASE-0.md`, `.env.example`, `MANIFEST.md`.
