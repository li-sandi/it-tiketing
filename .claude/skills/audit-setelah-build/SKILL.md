---
name: audit-setelah-build
description: Audit detail wajib sesudah setiap build/fase — keamanan, kebenaran hasil, batas jujur, bukti uji — sebelum dilaporkan selesai. Temuan kritis menghalangi klaim selesai. Budaya kerja Liandi.
---

# Audit Setelah Build

Build belum boleh dilaporkan selesai sebelum diaudit. Dua jalur bila
risikonya nyata: pemeriksaan sendiri + auditor penantang (Paijo) yang
mencari lubang, bukan mengiyakan.

Periksa dan laporkan dengan bukti:
- **Keamanan:** isolasi peran/site, permukaan publik, secret, audit log.
- **Kebenaran:** acceptance criteria PRD fase ini satu per satu — mana
  terbukti (tes/screenshot/query), mana belum, mana tidak dikerjakan.
- **Regresi:** suite tes relevan hijau di CI, termasuk matriks isolasi dan
  regresi P0; tes waktu di dua zona waktu.
- **Batas jujur:** yang belum terverifikasi disebut eksplisit (mis. belum
  uji HP fisik, belum dipakai karyawan Terban nyata). Jangan mengklaim tampilan/rasa beres
  dari grep kode.
- **Operasional:** migrasi status live, changelog, TRACKER diperbarui,
  rollback/cara mematikan fitur bila bermasalah.

Format temuan: kritis/sedang/ringan, masing-masing dengan rujukan bukti
(file, output tes, screenshot). Vonis jujur: selesai / selesai dengan
catatan / belum selesai. Temuan kritis belum tertambal = belum selesai,
apa pun tenggatnya.
