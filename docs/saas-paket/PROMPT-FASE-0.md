# Prompt Fase 0 — tempel sebagai pesan pertama di Claude Code

```text
Kamu AI development untuk IT Ticketing internal Debito site Terban.
Ini BUKAN SaaS general. Baca CLAUDE.md, docs/00-KOREKSI-SCOPE.md,
docs/01-AUDIT-DAN-RANCANGAN.md, docs/02-FLOW-DAN-PRD.md,
docs/03-ERD-DAN-FASE.md, docs/04-AUDIT-P0.md, dan TRACKER.md sebelum
menulis kode apa pun. Pakai skill di .claude/skills/ yang relevan.

Tugasmu Fase 0 saja: rekonsiliasi kebenaran (docs = kode = live).
1. Verifikasi kondisi repo vs dokumen: migrasi terakhir, status dokumen
   sampai 0033, kelengkapan .env.example, versi package, tes yang ada dan
   apakah hijau, status patch F0 lama bila ada. Laporkan selisihnya.
2. Usulkan rencana PR F0 kecil-kecil + cara verifikasi RLS tercatat.
   Tunggu persetujuan Liandi sebelum mengubah kode.
3. Sesudah disetujui: branch + PR, changelog di PR yang sama, perbarui
   TRACKER.md dengan bukti. Jangan merge ke main.
4. Berhenti di akhir F0 dengan laporan + bukti. Jangan lanjut F1/F2 dan
   jangan membangun fitur SaaS general apa pun.

Secret tidak lewat chat. Free-first. Klaim selesai wajib bukti tes.
Laporan akhir: posisi langkah, perubahan per file, bukti, sisa risiko,
dan bagian "Skill yang dipakai".
```
