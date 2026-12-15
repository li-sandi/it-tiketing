# Audit Celah & Fitur Belum Sempurna — IT Ticketing (8 Des 2026)

Basis: kode main `f700dd3`, tiga audit independen (keamanan/backend, fitur, DB/SLA/cron) + verifikasi ulang temuan kunci. Tanpa akses DB live; hal yang butuh cek produksi ditandai.

## Ringkasan

Fondasi serius (auth+peran di hampir semua mutasi, CSRF origin, AES-256-GCM, RLS 23 tabel, RPC service-role). Tidak ada celah kritis terbukti memberi admin tanpa prasyarat. Masalah terbesar: **mesin SLA tidak punya pemicu yang jalan, jalur publik bisa disalahgunakan, dan beberapa fitur setengah dibangun tidak pernah terhubung.**

## P0 — perbaiki dulu

1. **Cron SLA mati total.** GitHub `*/5` + weekly-report gagal tiap run (`CRON_BASE_URL`/`CRON_SECRET` kosong); Vercel hanya harian. Peringatan SLA, aging, auto-close sesuai SLA tidak terjadi, tanpa alarm. Bahkan setelah diisi, GitHub schedule best-effort tidak menjamin SLA respon P0 5 menit.
2. **Wildcard `ilike` nomor aset membocorkan ID AnyDesk/UV.** `remote-ids/route.ts:83` (+ publik, remote-credentials, aset/lookup) tanpa escape `%`/`_`. Pelapor publik bisa membuat tiket dengan pola nomor aset, lalu lookup pola sama dan menerima ID remote aset yang cocok tunggal. Perbaikan: `eq()` ternormalisasi / escape wildcard + tes pola.
3. **Rate limit IP bisa dipalsukan + banjir P0 publik.** IP dari entri pertama `x-forwarded-for`; klaim jumlah user terdampak dari publik langsung jadi P0 dengan kuota lebih besar (100/15 mnt), tanpa CAPTCHA/verifikasi. User sah satu NAT kantor bisa terblokir, penyerang lolos. Perbaikan: IP tepercaya platform, CAPTCHA/Turnstile, kuota global, mode insiden massal.
4. **PostgREST langsung melewati validasi aplikasi.** User login bisa insert tiket langsung (spam, kategori internal, tanpa rate limit/notifikasi); GA berpotensi membaca kolom sensitif tiket termasuk `akses_token`. Bila `0032` live, pemilik tiket bisa update `password_terenkripsi` langsung = plaintext + expiry sewenang-wenang. Perbaikan: cabut insert/update langsung, batasi kolom per peran via view/RPC.
5. **Self-check publik tanpa rate limit** menghabiskan kuota Gemini + membebani DB; deskripsi user dikirim ke Gemini tanpa pemberitahuan/penyaringan.

## Fitur dijanjikan tapi belum jadi / mati di tengah

- Komentar dua arah + notifikasi in-app (`0032`): tabel+lib saja, tidak ada UI/API; pelapor token tidak bisa membalas.
- Web push: UI langganan + service worker ada, pengiriman tidak pernah dipanggil alur nyata.
- Realtime `0032`: tidak ada `channel()` di klien.
- 4 komponen tidak terpasang: `ImageDropzone`, `ImageLightbox`, `MarkdownSteps`, `AdminNavigation` (form masih input file polos, Wiki tampil teks mentah).
- On-premise belum mandiri; build Docker tanpa env akan gagal prerender.

## Alur putus / setengah jadi

- Approval GA tidak menggerakkan tiket (ditolak tetap menunggu selamanya; restock tidak mengubah status/notify; `claimTicket` bisa melewati gerbang approval/stok).
- Tidak ada reopen/batal/serah-terima tiket.
- Tidak ada buat/undang/reset akun dari aplikasi (onboarding 400 user manual di Supabase).
- Token publik tunggal di localStorage, tanpa riwayat/pemulihan; token server tanpa expiry/hash/rotasi.
- Stok minimum tanpa alarm; stok tidak direservasi (dua tiket berebut stok terakhir sama-sama dijanjikan).
- Telegram satu arah; lampiran hanya 1 gambar ≤5MB dan tidak bisa ditambah sesudahnya; pencarian global tidak ada; riwayat terpotong 50/100 tanpa pagination.
- Wiki tanpa feedback/defleksi; aset tanpa lokasi/serial/garansi/umur/riwayat mutasi; tidak ada manifest PWA/draft form/deteksi duplikat.

## Kebenaran SLA & data

- Dedup notifikasi SLA unik per (tiket,jenis,penerima) tanpa level/deadline → aging berikutnya tidak pernah diingatkan lagi.
- Laporan kepatuhan hanya menilai resolusi, deadline sudah digeser pause/aging/reset pengadaan → angka menggelembung.
- Aturan SLA tersebar di 4+ tempat; `workdays` settings dekoratif (Sabtu–Minggu hardcode); respon P3 jam dinding termasuk akhir pekan.
- Cron memuat tiket tanpa pagination/filter deadline, loop sekuensial → risiko timeout/terpotong diam-diam saat insiden massal.
- `0032` tanpa `0033` merusak pause SLA (`pg_catalog.greatest`); status live belum terkonfirmasi.
- Weekly report menandai terkirim walau 0 terkirim, bisa dobel, tahun UTC + kuartal hardcoded.

## Keamanan sedang

Enumerasi aset anonim (nama/RAM), upload lampiran tanpa kuota, push endpoint arbitrer (SSRF terbatas), audit reveal kredensial tidak fail-closed, GA/IT bisa hapus/import-overwrite aset tanpa audit, tidak ada security header, cron GET tanpa rate limit, enkripsi tanpa rotasi kunci/KDF passphrase, CSRF origin hanya bila header ada, error DB diteruskan ke klien, approval race, cache profil peran lama, dependency tertinggal patch (CVE belum terverifikasi, npm audit terblokir registry), Docker membuka 5432/6379 + password default.

## Operasional

Retensi hampir nol (log, event, lampiran, subscription basi menumpuk; password kedaluwarsa tetap tersimpan), backup hanya pg_dump tanpa Storage/Auth/checksum/offsite, restore tanpa `--clean`, `run-migrations.mjs` menjalankan ulang semua migrasi tanpa pencatat/transaksi, observability nyaris nol (79 console.error, tanpa heartbeat/health/alarm), indeks belum mengikuti query operasional, jalur kritis (trigger/RLS/RPC/cron) tidak dites integrasi DB dan E2E tidak jalan di CI.

## Belum ada & layak

Banner insiden massal + "saya juga terdampak", pengingat tiket menggantung, template tiket cepat 5 masalah terbanyak, QR `/lapor` per ruangan, laporan tren/problem berulang/defleksi, catatan internal IT (sudah disiapkan `is_internal`), ekspor CSV aset/stok.

## Jangan dibangun

Multi-site aktif, AI chatbot/RAG lanjutan, aplikasi native, WA bot resmi, CMDB/ERP, gamifikasi, microservices, ML prioritas, ITIL penuh.

## Perlu verifikasi live (hanya Liandi/produksi)

Signup Supabase terbuka? RLS/grant/storage drift dari migrasi? `0032–0033` live? MFA admin/IT? Kekuatan & rotasi secret? Proxy benar menimpa `x-forwarded-for`? Akun layanan atas nama siapa?

## Urutan perbaikan usulan

1. Hidupkan satu pemicu cron + heartbeat/alarm (F2) — atau jujurkan SLA.
2. Tutup wildcard aset + IP tepercaya/CAPTCHA/kuota P0 + rate-limit self-check.
3. Cabut PostgREST langsung yang melewati validasi; batasi kolom GA; cabut update password langsung.
4. Selesaikan yang setengah dibangun: komentar token + in-app/web-push terhubung, pasang 4 komponen, Realtime seperlunya.
5. Tutup alur putus: approval menggerakkan tiket, reopen/serah-terima, alarm+reservasi stok, dedup SLA per level, metrik kepatuhan jujur.
6. Onboarding akun, banner insiden massal, retensi/backup/restore terbukti, tes DB di CI.
