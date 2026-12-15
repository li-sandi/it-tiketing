---
name: ai-build-flow
description: Alur baku Liandi membangun web/app dengan AI — perencanaan min 2 AI, flow, PRD, ERD, pecahan fase, semua .md, lalu AI development membaca .md dan menjalankan fase berurut dengan cek & review. Pakai untuk setiap fitur/fase baru.
---

# Alur Bangun dengan AI

1. Perencanaan min 2 AI: pelaksana + penantang yang menguji asumsi.
2. Detailkan maksud: masalah, pengguna, scope, non-goals, kriteria sukses.
   Kabur → tanya Liandi sekali, jangan menebak lalu membangun.
3. Flow pengguna + sistem, termasuk cabang error.
4. PRD: fitur, prioritas, acceptance criteria per fitur.
5. ERD/model data; tidak ada lapisan data → tulis alasannya.
6. Pecahan fase berurut; tiap fase deliverable + verifikasi.
7. Semua disimpan .md di repo (`docs/`) — single source of truth, bukan chat.
8. AI development membaca semua .md sebelum coding.
9. Jalankan fase berurut. Flow/PRD/ERD terbukti salah → berhenti, minta
   putusan, jangan re-plan diam-diam.
10. Rajin cek & review: tes (TZ Asia/Jakarta + UTC), verifikasi independen,
    jangan percaya hasil AI tanpa bukti.

Tetap berlaku: branch+PR, merge hanya instruksi Liandi, free-first,
satu laporan komprehensif ramah awam di akhir fase, secret tidak di chat,
tracker checklist diperbarui tiap langkah dan dilaporkan posisinya.
