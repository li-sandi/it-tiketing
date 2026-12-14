# Cara Pasang Paket Claude Code — SaaS Tiketing

Paket ini isinya pagar + skill + dokumen PRD supaya Claude Code langsung
kerja dengan aturan main kita, bukan ngarang sendiri.

## 5 langkah pasang

1. **Buat repo baru** (usulan Paijo: repo bersih khusus SaaS, jangan campur
   data kantor). Di GitHub: New repository → beri nama → Private → Create.
   Clone ke laptopmu.
2. **Salin isi paket ini ke akar repo** — bukan foldernya, isinya:
   `CLAUDE.md`, folder `.claude/`, folder `docs/`, `TRACKER.md`,
   `PROMPT-FASE-0.md`, `.env.example` harus sejajar dengan file repo lain.
   Catatan: folder `.claude` diawali titik, di Windows Explorer aktifkan
   "Hidden items" (View → Show → Hidden items) supaya kelihatan.
3. **Commit + push** isi paket itu sebagai commit pertama, supaya Claude
   dan Paijo membaca versi yang sama.
4. **Buka Claude Code di folder repo itu**, lalu tempel isi
   `PROMPT-FASE-0.md` sebagai pesan pertama. Claude akan membaca
   `CLAUDE.md` + `docs/` + skill di `.claude/skills/` secara otomatis.
5. **Jangan isi secret di chat.** Nanti saat Claude butuh Supabase/Redis,
   salin `.env.example` jadi `.env` dan isi nilainya di file itu saja.
   File `.env` jangan pernah di-commit (pastikan ada di `.gitignore`).

## Isi paket

- `CLAUDE.md` — aturan proyek yang dibaca Claude setiap sesi.
- `.claude/skills/` — 13 skill (daftar + asal-usul di `MANIFEST.md`),
  termasuk skill baru `saas-multitenancy` yang dibuat khusus dari PRD kita.
- `docs/` — flow, PRD, ERD+fase, audit P0 sistem lama.
- `TRACKER.md` — checklist fase; Claude wajib memperbaruinya tiap langkah.
- `PROMPT-FASE-0.md` — pesan pertama untuk Claude Code.
- `.env.example` — daftar nama variabel lingkungan (tanpa nilai rahasia).

## Yang belum diputuskan (Claude dilarang menebak)

Harga + batas paket, kanal notifikasi (Telegram vs email), repo baru vs
lama, onboarding pilot manual, jam dukungan, badan usaha/UU PDP.
Detailnya di `docs/02-PRD.md` §6.
