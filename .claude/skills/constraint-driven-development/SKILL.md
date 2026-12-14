---
name: constraint-driven-development
description: Quality bar proyek ditulis sebagai kontrak dan agent dilarang diam-diam menurunkannya — gerbang keamanan/tes/performa/aksesibilitas eksplisit per fase, pelanggaran gerbang menghentikan klaim selesai.
---

# Constraint-Driven Development

Adaptasi Paijo untuk proyek ini. Kontrak kualitas proyek ini:

- **Keamanan:** matriks isolasi tenant hijau di CI; tidak ada tabel tenant
  tanpa RLS; tidak ada secret di repo/log; permukaan publik ber-rate-limit.
- **Kebenaran:** angka dashboard = angka sumber yang sama; laporan SLA
  hanya dipercaya bila heartbeat cron sehat, selain itu badge jujur.
- **Tes:** unit/integrasi jalur kritis (RLS/RPC/cron/billing) + E2E
  perjalanan utama jalan di CI; tes waktu lolos TZ Asia/Jakarta + UTC.
- **Performa:** antrian/dashboard tetap responsif pada data pilot realistis;
  query berpaginasi, tidak memuat semua tiket untuk dihitung di memori.
- **Tampilan:** audit visual desktop+mobile sebelum klaim selesai;
  tidak ada overflow, kontras terbaca, status kosong/error jujur.
- **Biaya:** free-first; kuota per tenant; tidak ada API berbayar anonim.

Aturan main: gerbang yang gagal tidak boleh dilonggarkan agar PR lolos.
Pilihan yang sah hanya: perbaiki penyebabnya, atau berhenti dan minta
putusan Liandi untuk mengubah kontraknya secara tertulis.
