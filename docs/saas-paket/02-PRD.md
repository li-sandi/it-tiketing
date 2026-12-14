# PRD — SaaS Multi-Tenant IT+GA Ticketing (v1)

Status: draf keputusan 14 Des 2026 malam. Liandi memilih **langsung SaaS
multi-tenant** (menggantikan keputusan 9 Des "keep dulu, fokus kantor").
Disusun Paijo + AI penantang sesuai ai-build-flow. Pasangan dokumen:
`06-FLOW-SAAS-MULTITENANT.md` (flow), `08-ERD-DAN-FASE-SAAS.md` (data + fase).
Dokumen lama 01–05 tetap berlaku sebagai bukti audit sistem existing.

Cara membaca tanda keputusan:
- **[TERKUNCI]** = sudah diputuskan (Liandi atau default aman Paijo); Claude
  Code membangun sesuai ini.
- **[MENUNGGU LIANDI]** = keputusan bisnis/hukum; nilai usulan ditulis, tapi
  bagian itu tidak boleh dianggap final dan tidak boleh ditebak Claude.
  Fase yang bergantung padanya berhenti di gerbang sampai Liandi menjawab.

## 1. Masalah & peluang

Perusahaan Indonesia 20–200 karyawan (koperasi/BPR, klinik, sekolah,
distributor, UMKM yang naik kelas) umumnya tidak punya tim IT besar. Laporan
masalah IT/GA berjalan lewat grup WhatsApp: tidak tercatat, tidak ada SLA,
aset tidak terlacak, atasan tidak punya angka. Aplikasi ticketing enterprise
terlalu ribet dan mahal untuk mereka.

Produk ini menjual hasil, bukan aplikasi: *karyawan lapor tanpa akun lewat QR,
IT/GA mengerjakan dari satu antrian, atasan melihat ringkasannya, aset
tercatat.* Pembeda dari ticketing generik: dibangun dari praktik IT support
nyata (kategori 2 langkah, stok sparepart, kredensial remote aman, approval
pengadaan) dan kelak toolkit endpoint sebagai add-on.

Persona dibedakan tegas:
- **Pembeli**: pemilik/GA/manajer operasional — peduli harga, kemudahan,
  bukti laporan untuk atasan/audit.
- **Pengguna harian**: agent IT/GA (sering 1–3 orang, kadang merangkap) dan
  seluruh karyawan sebagai pelapor.
Debito (±400 user, 1 site) adalah bahan uji, **bukan** bukti pasar dan bukan
patokan harga.

## 2. Scope v1

### Masuk v1 [TERKUNCI]

1. Registrasi organisasi + verifikasi email + trial 14 hari Pro tanpa kartu.
2. Keanggotaan multi-organisasi (satu email, banyak organisasi, peran per organisasi).
3. Halaman lapor publik per tenant `/o/[slug]/lapor` + QR + token status +
   komentar dua arah tanpa akun.
4. Antrian tiket: prioritas P0–P3, claim/tugas, pause SLA beralasan,
   serah-terima, gabung duplikat, reopen, rating, auto-close.
5. SLA preset per prioritas yang bisa diubah admin tenant; jam kerja + hari
   libur per tenant; satu sumber kebenaran aturan SLA.
6. Kategori 2 langkah dari template, bisa diubah tenant.
7. Aset sederhana: nomor aset, nama, pemilik, lokasi, kondisi, garansi +
   lisensi sebagai field, riwayat tiket per aset, import/ekspor CSV.
8. Stok sparepart dasar + alarm stok minimum + reservasi (warisan existing,
   disederhanakan bila perlu).
9. Approval sederhana untuk pengadaan/upgrade (GA/admin menyetujui, tiket bergerak).
10. Kredensial remote opsional per tenant (enkripsi, kedaluwarsa, audit, auto-purge).
11. Notifikasi satu kanal utama terbukti (lihat §6) + halaman status.
12. Dashboard ringkas atasan + laporan mingguan per tenant.
13. Import CSV/Excel user+aset (pratinjau, laporan baris gagal, idempoten),
    ekspor data tenant.
14. Billing manual transfer + aktivasi platform admin; batas paket ditegakkan server.
15. Audit log tenant (aksi sensitif) + audit platform (akses dukungan, billing, bekukan tenant).
16. Knowledge base sederhana paket Pro: artikel SOP ditulis manual, tampil
    sebagai saran di halaman lapor. Tanpa AI.
17. Halaman privasi + syarat layanan + halaman harga (sebelum signup publik).
18. Mode insiden massal per tenant (banner + tiket induk + "saya juga terdampak").

### Non-goals v1 [TERKUNCI] — ditulis agar tidak dibangun "kalau sempat"

Modul GA penuh (pengadaan/vendor/maintenance berkala/berita acara/QR serah
terima — GA di v1 cukup peran agent departemen GA), KB cerdas/AI chatbot/
self-check Gemini, toolkit endpoint/agent PC, payment gateway, multi-cabang
di dalam satu tenant, subdomain per tenant (v1 path `/o/[slug]`), WA bot resmi,
aplikasi native, realtime, web-push, gamifikasi, CMDB/ERP, ML prioritas,
ITIL penuh, bahasa selain Indonesia, SSO/SAML, API publik untuk pelanggan.

## 3. Gerbang fondasi — syarat sebelum tenant eksternal [TERKUNCI]

Kelima P0 audit 8 Des (`04-AUDIT-CELAH-DAN-FITUR.md`) berubah kelas di
multi-tenant: dari celah internal menjadi kebocoran antarperusahaan. Karena
itu penutupannya adalah **gerbang fase 0**, bukan backlog:

1. Cron SLA satu pemicu otoritatif + heartbeat + alarm kegagalan.
2. Lookup nomor aset `eq()` ternormalisasi dalam lingkup organisasi; wildcard
   `%`/`_` tidak mengembalikan apa pun.
3. IP tepercaya platform (bukan `x-forwarded-for` mentah), rate limit per
   tenant + global, CAPTCHA/Turnstile, klaim publik tidak otomatis P0.
4. Jalur PostgREST langsung yang melewati validasi dicabut; kolom sensitif
   (`akses_token`, kata sandi terenkripsi) tidak terbaca peran tak berhak.
5. Self-check publik berbayar-API tidak ada di v1 (dihapus/dimatikan, bukan
   sekadar di-rate-limit).

**Larangan eksplisit:** tidak ada signup publik dan tidak ada tenant eksternal
sebelum gerbang ini lolos tes pembukti §9.1–9.2 di CI.

## 4. Tenant isolation — syarat produk, bukan detail teknis [TERKUNCI]

1. Setiap tabel tenant punya `organization_id` NOT NULL + RLS aktif; policy
   berbasis keanggotaan organisasi, diuji SELECT/INSERT/UPDATE/DELETE
   termasuk tabel anak (event, komentar, lampiran, mutasi stok).
2. Foreign key komposit `(organization_id, id)` agar baris anak tidak bisa
   menunjuk induk tenant lain walau ID ditebak.
3. Service-role hanya lewat daftar route terinventaris di kode; organisasi
   diambil dari sesi/keanggotaan terverifikasi, **tidak pernah** dari body
   request; menerima `organization_id` dari klien untuk tulis = dilarang.
4. Storage lampiran: path per organisasi + policy storage berbasis organisasi,
   signed URL umur pendek, kuota per tenant, validasi tipe/ukuran di server.
5. Token publik terikat organisasi+tiket, di-hash, kedaluwarsa, bisa dirotasi.
6. Cache/rate-limit Redis: semua key berprefiks organisasi (atau user+organisasi);
   batas dua lapis per tenant + global.
7. Pencarian/FTS/autocomplete terfilter organisasi di level query.
8. Cron/notifikasi per tenant terisolasi; pemetaan kanal Telegram/email ke
   organisasi diverifikasi kode tautan sekali pakai.
9. Ekspor terlingkup organisasi + tercatat audit.
10. Platform admin terpisah; akses dukungan sementara+beralasan+teraudit+
    pemberitahuan admin tenant; kredensial remote tenant tidak pernah terlihat platform.

## 5. Peran & izin [TERKUNCI]

Peran tenant: **owner** (semua + billing + hapus org), **admin** (pengaturan,
anggota, aset, laporan), **agent** (departemen IT/GA/Umum; kerjakan tiket,
catatan internal, kredensial remote bila diaktifkan), **requester** (buat+lihat
tiket sendiri). Pelapor publik bukan peran — aksesnya hanya token tiketnya.
Matriks izin ditulis per aksi di kode (satu sumber), bukan per halaman;
menyembunyikan tombol bukan penegakan izin. Peran global lama
(user/it/ga/admin) dihapus, diganti peran di dalam organisasi.

## 6. Keputusan produk

| Hal | Keputusan | Tanda |
|---|---|---|
| Tenancy URL | Path `/o/[slug]/...`; slug unik, huruf kecil-angka-strip, kata terlarang (admin, api, app, login, dsb.), ganti slug dibatasi + slug lama dikarantina | TERKUNCI |
| Billing v1 | Transfer manual + aktivasi platform admin; gateway menyusul | TERKUNCI |
| Struktur harga | Per organisasi per bulan, paket Starter/Pro (+ add-on kelak) | TERKUNCI struktur |
| Angka harga & batas paket | Usulan awal untuk tes: Starter maks 3 agent, Pro maks 10 agent; harga rupiah **belum ditentukan** | MENUNGGU LIANDI |
| Trial | 14 hari Pro, tanpa kartu, verifikasi email wajib | TERKUNCI (durasi bisa diubah Liandi) |
| Masa tenggang | 30 hari baca-saja + ekspor, lalu hapus permanen sesudah pemberitahuan | TERKUNCI |
| Kanal notifikasi v1 | Satu kanal: Telegram grup IT tenant (warisan existing, gratis) **atau** email; rekomendasi Paijo Telegram dulu, email untuk owner/billing saja | MENUNGGU LIANDI pilih |
| Onboarding awal | Concierge: Liandi membantu tenant pilot pertama secara manual; wizard cukup dasar | MENUNGGU LIANDI |
| SLA ke pelanggan | SLA di aplikasi = target internal tenant; **bukan** jaminan kontraktual/uptime berbayar di v1 | TERKUNCI |
| Bahasa & waktu | Indonesia saja; format id-ID; zona waktu per organisasi, default Asia/Jakarta | TERKUNCI |
| Retensi data berhenti langganan | Tenggang 30 hari lalu hapus; ekspor tersedia selama tenggang | TERKUNCI |
| Posisi UU PDP | Usulan: tenant = pengendali data, operator SaaS = pemroses; halaman privasi+syarat sebelum signup publik; minimisasi data; pemberitahuan sebelum data ke pihak ketiga (di v1 tidak ada AI pihak ketiga) | MENUNGGU LIANDI + tinjauan hukum manusia sebelum jualan serius |
| Repo | Usulan Paijo: repo baru bersih untuk SaaS (tanpa data/secret/jejak Debito), kode existing jadi referensi/porting selektif. Alternatif lanjut `li-sandi/it-tiketing` butuh akses push + pembersihan kepemilikan | MENUNGGU LIANDI |
| Data Debito | **Tidak** dimigrasikan ke SaaS tanpa keputusan Liandi + izin kantor eksplisit. Uji migrasi memakai tenant dummy/salinan teranonimkan | TERKUNCI larangannya |
| Jam dukungan | Ditulis jujur di halaman harga (hari/jam kerja, kanal, target respon); tidak menjanjikan 24/7 | MENUNGGU LIANDI angka |
| Badan usaha/invoice/pajak | Harus beres sebelum uang pertama diterima | MENUNGGU LIANDI |

## 7. Paket (struktur) [TERKUNCI struktur, angka MENUNGGU LIANDI]

- **Starter**: ticketing + halaman lapor publik + aset + dashboard ringkas.
- **Pro**: Starter + KB SOP sederhana + approval pengadaan + stok sparepart +
  kredensial remote + laporan mingguan + batas agent/lampiran lebih besar.
- **Add-on kelak** (bukan v1): toolkit endpoint, modul GA penuh, multi-cabang.
Batas ditegakkan server/DB. Downgrade/trial habis tidak menghapus data;
fitur di atas paket menjadi baca-saja dengan pesan upgrade.

## 8. Biaya & free-first [TERKUNCI]

Free-first tetap, tapi dengan pagar: kuota lampiran+email+fitur berbiaya per
tenant, tidak ada API berbayar yang bisa dibakar anonim, dan titik pemicu
upgrade infrastruktur ditulis angkanya di dokumen operasional fase 5
(mis. jumlah tenant aktif/ukuran DB/bandwidth) — bukan "nanti kalau ramai".
Layanan berbayar apa pun hanya sesudah cek harga + persetujuan eksplisit Liandi.

## 9. Acceptance criteria — tes pembukti wajib

Selesai berarti terbukti, bukan diklaim. Tes berikut jalan di CI; fase tidak
lolos tanpa buktinya (output tes/screenshot/query).

1. **Matriks isolasi tenant**: 2 tenant uji × semua tabel tenant ×
   SELECT/INSERT/UPDATE/DELETE via API aplikasi, PostgREST langsung JWT
   tenant A, dan anon key — semua akses lintas tenant gagal.
2. **Regresi P0**: wildcard aset kosong; banjir publik kena batas per tenant
   tanpa memblokir tenant lain; IP palsu tidak mengubah kuota; insert tiket
   PostgREST langsung ditolak; kolom sensitif tidak terbaca tak berhak.
3. **Service-role**: mengubah `organization_id` di body tidak membaca/memindah
   data tenant lain; inventaris route service-role terdaftar.
4. **Storage**: lampiran A tidak terakses B/anonim; signed URL kedaluwarsa mati;
   kuota tenant ditegakkan.
5. **Token publik**: token A tidak membuka tiket B; kedaluwarsa/rotasi bekerja;
   komentar token hanya ke tiketnya; catatan internal tidak tampil publik.
6. **Plan limits server**: melewati batas agent/modul ditolak API; trial habis
   → tenggang baca-saja tanpa kehilangan data; aktivasi manual teraudit.
7. **Onboarding**: daftar → tiket pertama via QR tanpa sentuhan dashboard
   Supabase; import baris rusak menghasilkan laporan; import ulang idempoten.
8. **Cron lintas tenant**: cron mati memicu alarm; beban tenant besar tidak
   menunda SLA tenant lain melewati ambang fase; notifikasi tidak pernah ke
   kanal tenant lain (tes pemetaan kanal).
9. **Ekspor & hapus tenant**: ekspor hanya data sendiri; hapus menghilangkan
   DB+storage sesudah tenggang; tenant lain tidak tersentuh; slug terkarantina.
10. **Visual**: audit tampilan nyata desktop + mobile ±390px semua halaman
    utama (daftar, onboarding, lapor, status, antrian, detail, dashboard,
    pengaturan, billing) — screenshot dilihat, bukan grep kode.
11. **Waktu**: tes SLA/jam kerja lolos di TZ Asia/Jakarta dan UTC.

## 10. Risiko utama & mitigasi (ringkas dari penantang)

- **Pesaing sebenarnya grup WhatsApp gratis** → QR lapor fisik, onboarding
  concierge pilot, bukti angka sebelum/sesudah; fitur bukan penjualnya.
- **Dukungan solo founder yang masih bekerja penuh waktu** → jam dukungan jujur,
  target pasar sempit dulu (pilot 3–5 tenant), jangan promosi massal sebelum operasional siap.
- **Kepercayaan BPR/klinik/koperasi** → halaman keamanan satu lembar (isolasi,
  backup, enkripsi, lokasi data), restore drill terbukti sebelum tenant berbayar.
- **Abuse signup/jalur publik** → verifikasi email, CAPTCHA, kuota trial,
  kemampuan membekukan tenant sebelum promosi.
- **Biaya diam-diam per tenant** → kuota + harga per organisasi yang menutup
  biaya tenant terberat, bukan rata-rata.
- **Legal/fiskal** → badan usaha, invoice/pajak, syarat+privasi, pemisahan
  aset produk dari aset kantor sebelum uang pertama.

## 11. Kriteria sukses v1

Bukan "aplikasi jadi", tapi: (1) gerbang fondasi + matriks isolasi lolos CI,
(2) 3–5 tenant pilot memakai mingguan tanpa didorong manual terus-menerus,
(3) minimal 1 tenant membayar dan memperpanjang, (4) restore drill + alarm
cron terbukti, (5) Liandi bisa mengoperasikan dukungan dalam jam yang ia
sanggupi. Angka target pilot final: MENUNGGU LIANDI.

## Skill yang dipakai menyusun PRD ini

`ai-build-flow` (dua AI + flow/PRD/ERD/fase), `planning-with-files` (tracker),
`constraint-driven-development` (gerbang kualitas tertulis),
`senior-security` (isolasi tenant, permukaan publik),
`supabase-pro` + `supabase-postgres-best-practices` (RLS, FK komposit),
`nextjs-pro` + `nextjs-supabase-auth` (stack existing),
`e2e-testing-pro` (matriks isolasi di CI), `ponytail` (memangkas GA penuh/KB
cerdas/toolkit dari v1), `audit-setelah-build` + `audit-visual-tampilan`
(acceptance criteria §9.10). Sengaja tidak dipakai: skill desain visual
(`impeccable` dll. — fasenya nanti saat UI dibangun), `privacy-policy`
(dipakai fase 5 saat menyusun halaman privasi, bukan sekarang),
`security-audit-cloudflare` (bukan stack proyek ini).
