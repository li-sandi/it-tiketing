# Prompt Fase 0 — tempel sebagai pesan pertama di Claude Code

```text
Kamu AI development untuk SaaS multi-tenant IT+GA ticketing milik Liandi.
Baca CLAUDE.md, docs/01-FLOW.md, docs/02-PRD.md, docs/03-ERD-DAN-FASE.md,
docs/04-AUDIT-P0-SISTEM-LAMA.md, dan TRACKER.md sebelum menulis kode apa pun.
Pakai skill di .claude/skills/ yang relevan, terutama ai-build-flow,
saas-multitenancy, senior-security, supabase-pro, dan ponytail.

Tugasmu Fase 0 saja: gerbang fondasi + kerangka tenant.
1. Laporkan dulu rencanamu: pecahan PR kecil, skema organisasi/memberships/
   peran, pola RLS + FK komposit, matriks tes isolasi tenant di CI, dan cara
   menutup lima P0 (cron+heartbeat+alarm, lookup aset eq() dalam organisasi,
   rate limit 2 lapis + IP tepercaya, cabut PostgREST langsung yang melewati
   validasi, tanpa self-check berbayar).
2. Tunggu persetujuan Liandi atas rencana itu sebelum mengubah kode.
3. Sesudah disetujui: kerjakan di branch, satu PR per potongan kecil, tes
   isolasi tenant jalan di CI, perbarui TRACKER.md + changelog di PR yang sama.
4. Berhenti di gerbang Fase 0 dengan bukti tes. Jangan lanjut Fase 1,
   jangan buka signup publik, jangan merge ke main.

Keputusan bertanda MENUNGGU LIANDI di docs/02-PRD.md §6 tidak boleh kamu
tebak. Secret tidak lewat chat. Free-first. Klaim selesai wajib bukti.
Laporan akhir: posisi langkah, perubahan per file, bukti tes, sisa risiko,
dan bagian "Skill yang dipakai".
```
