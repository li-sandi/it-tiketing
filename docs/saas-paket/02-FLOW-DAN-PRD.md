# Flow & PRD — Gelombang Berikutnya IT Ticketing

Prinsip: tidak menambah fitur besar. Gelombang ini membuat sistem **terbukti dipakai, jujur statusnya, dan tetap jalan saat pembuatnya tidak ada.** Free-first, branch+PR, merge hanya atas instruksi Liandi.

## Flow target (yang diperbaiki, bukan diganti)

1. **Pelapor publik** membuka `/lapor` (atau QR/link pendek) → kategori 2 langkah → Cek Mandiri → kirim → menerima token status → bisa berkomentar & menerima kabar via halaman token **tanpa akun** → rating saat selesai. Cabang error: stok kosong → tetap ke IT dulu, `menunggu_pengadaan` hanya setelah IT memutuskan butuh barang (MIko, 23 Des 2026); insiden massal → banner status + tiket induk, bukan 50 tiket duplikat dan bukan kena rate limit.
2. **IT** menerima notifikasi di **satu kanal utama yang terbukti dibaca** (kandidat: Telegram) → `/antrian` urut prioritas → ambil tiket → kredensial remote dibuka teraudit → solusi dicatat → promosi Wiki bila layak.
3. **GA** menyetujui/menolak approval (pengadaan, upgrade RAM) dan mengelola stok.
4. **Sistem** menjalankan SLA check/auto-close dari **satu pemicu otoritatif**; kegagalan/ keterlambatan pemicu mengirim alarm Telegram ke IT. Laporan kepatuhan SLA hanya dipercaya bila heartbeat cron sehat.
5. **Admin/pengganti Liandi** bisa memulihkan sistem dari dokumen saja: docs = kode = live, daftar env lengkap, prosedur secret & restore yang pernah diuji.

## PRD per fase (acceptance criteria ringkas)

### F0 — Rekonsiliasi kebenaran (docs = kode = live)
- README, supabase/README, runbook, CHANGELOG diperbarui sampai migrasi `0033`; status live tiap migrasi dicatat eksplisit.
- `.env.example` lengkap termasuk VAPID; versi package dinaikkan dari `0.1.0`.
- Verifikasi RLS (`scripts/verify-rls.sql`) terhadap DB live tercatat hasilnya.
- Selesai bila: orang baru bisa setup dari dokumen tanpa bertanya, dan tidak ada klaim live yang tidak terbukti.

### F1 — Ukur adopsi (sebelum fitur apa pun)
- Angka mingguan: tiket masuk/hari via sistem, publik vs login, rating terkumpul, defleksi Cek Mandiri, perbandingan laporan WA/lisan (hitung manual 1 minggu).
- Selesai bila: ada baseline tertulis; prioritas F4 dipilih dari angka ini, bukan tebakan.

### F2 — Pemicu SLA yang bisa dipercaya + insiden massal
- Satu sumber cron otoritatif; tumpang tindih Vercel harian vs GitHub 5-menit dihilangkan/dijelaskan.
- Alarm Telegram bila cron gagal/terlambat melewati ambang.
- Rate limit dibedakan untuk IP kantor vs identitas/nomor aset; mode insiden massal (banner + tiket induk) menggantikan blokir saat pelaporan serentak.
- Selesai bila: simulasi cron mati memicu alarm, dan simulasi 50 laporan serentak dari satu IP tidak ada yang terblokir sia-sia.

### F3 — Komunikasi pelapor publik + rapikan kanal
- Pemegang token `/status/[token]` bisa berkomentar dan menerima kabar tanpa akun (verifikasi dulu apakah 0032 sudah menyediakan jalurnya).
- Kanal notifikasi dipangkas jadi 2 yang terbukti dibaca (kandidat Telegram IT + in-app/status user); sisanya dibekukan/dimatikan secara sadar, bukan mati diam-diam.
- Selesai bila: pelapor publik tidak perlu WA hanya untuk menanyakan status, dan setiap kanal aktif terbukti terkirim.

### F4 — Kepemilikan, pemulihan, lalu fitur kecil berbasis data
- Prosedur tertulis: pemilik akun tiap layanan, lokasi secret, rotasi kunci enkripsi, backup + restore drill yang benar-benar dijalankan dan dicatat.
- Keputusan sadar: visibilitas repo publik + lisensi, on-premise diteruskan atau dibekukan sebagai opsi.
- Fitur kecil hanya dari data F1 (mis. QR `/lapor`, template masalah terbanyak, pengingat `menunggu_user` menggantung).
- Selesai bila: restore drill lolos di lingkungan uji dan tidak ada secret kritis yang hanya dipegang satu orang tanpa prosedur.

## Non-goals gelombang ini

Multi-site/Sleman, AI chatbot/RAG lanjutan, aplikasi native, WhatsApp bot resmi, CMDB/ERP, gamifikasi, microservices, ML prioritas.
