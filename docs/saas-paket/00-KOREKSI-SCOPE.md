# Koreksi Scope — Bukan SaaS General, Debito Terban Dulu

Koreksi Liandi 15 Des 2026 pagi: *"ehhh bukan yang saas untuk general lho
tapi untuk debito terban dulu."*

Dokumen ini **menggantikan** arah dokumen 06–08 (PRD SaaS general
multi-tenant) dan paket `paket-claude-code-saas-tiketing.zip` sebagai
instruksi kerja. Dokumen 06–08 tidak dihapus — statusnya turun menjadi
bahan masa depan bila suatu hari versi general benar-benar diputuskan —
tetapi **tidak boleh dipakai Claude Code sebagai scope sekarang**.

## Scope yang benar sekarang

Produksi di Claude Code adalah **sistem internal IT+GA untuk Debito site
Terban terlebih dahulu**: karyawan Terban lapor masalah, IT/GA mengerjakan
dari satu antrian, atasan melihat ringkasan, aset tercatat. Fokus kantor
sendiri dulu, membuktikan adopsi dan manfaat nyata di satu site, baru
memikirkan site lain apalagi dijual.

## Yang dicabut dari scope (jangan dibangun)

Signup perusahaan publik, multi-tenant untuk pelanggan luar, billing/
transfer/paket Starter-Pro, trial, batas paket, landing page harga,
onboarding perusahaan asing, payment gateway, badan usaha/invoice untuk
jualan, jam dukungan pelanggan. Semua pertanyaan menunggu Liandi soal
harga/UU PDP penjual/concierge pilot eksternal **gugur**.

## Yang tetap berlaku dari kerja kemarin

- Lima P0 audit 8 Des tetap gerbang pertama: cron SLA mati, wildcard aset
  bocorkan ID AnyDesk/UV, banjir P0 publik, PostgREST melewati validasi,
  self-check boros kuota. Di internal pun ini celah nyata.
- Paket skill + CLAUDE.md tetap dipakai, versi revisi Terban
  (`paket-claude-code-debito-terban.zip`): 12 skill, tanpa skill
  saas-multitenancy sebagai penggerak scope.
- Arsitektur boleh tetap rapi per site/peran (data Terban tidak tercampur
  site lain, RLS per peran/site) supaya masa depan tidak terkunci —
  tapi itu pagar kebersihan, bukan alasan membangun fitur SaaS.
- Branch+PR, merge hanya instruksi Liandi, free-first, audit kode+visual,
  tracker per langkah, laporan "Skill yang dipakai".

## Roadmap yang berlaku lagi

Roadmap internal dokumen 01–04, dengan Terban sebagai site pertama:

- **F0 Rekonsiliasi** docs=kode=live sampai migrasi 0033 (patch 8 Des
  belum push; akses GitHub masih pull-only — perlu dibereskan Liandi).
- **F1 Ukur adopsi Terban**: baseline tiket via sistem vs WA/lisan 1 minggu.
- **F2 Fondasi P0**: cron SLA + heartbeat/alarm, tutup wildcard aset,
  anti-banjir publik, cabut PostgREST langsung, insiden massal.
- **F3 Komentar token publik + rapikan kanal** notifikasi yang terbukti dibaca.
- **F4 Kepemilikan + alur putus + fitur dari data**: approval GA bergerak,
  reopen/serah-terima, stok alarm/reservasi, backup+restore drill,
  QR lapor per ruangan Terban, template masalah terbanyak.
- **F5 Super app IT+GA Terban** (sesudah F0–F4 terbukti): modul GA,
  satu data aset + QR + berita acara, analitik atasan, KB dari tiket lama.
  Butuh PRD sendiri; jangan dilompati.

## Keputusan yang masih menunggu Liandi (versi internal)

1. Repo kerja: lanjut `li-sandi/it-tiketing` (perlu akses push Write untuk
   Paijo/Claude) atau repo baru — untuk internal, lanjut repo existing
   lebih masuk akal karena sistemnya sudah jalan untuk Debito.
2. Produksi sekarang di mana, akun layanan atas nama siapa, migrasi
   0032–0033 sudah live atau belum.
3. Adopsi nyata di Terban vs WA + mandat manajemen site.
4. Jumlah tim IT/GA Terban + pengganti; SLA resmi atau target sendiri.
5. Kanal notifikasi utama yang terbukti dibaca tim Terban.
