# IT Ticketing Debito Jogja — Audit & Rancangan Pengembangan

Tanggal: 7 Desember 2026 · Repo: github.com/li-sandi/it-tiketing · Metode: baca teks polos (README, CHANGELOG, docs/DOKUMENTASI_SISTEM.md, docs/RUNBOOK_ONPREM.md, struktur app/lib/components/supabase/tests/.github, .env.example, vercel.json, workflow CI/SLA, migrasi 0032–0033) + AI penantang independen (alur ai-build-flow). **Belum ada kode yang dijalankan** — clone kena flag execution-risk, verifikasi tes/build menunggu izin eksplisit Liandi.

## Kesimpulan utama

Sistem ini **bukan kekurangan fitur**. Fiturnya sudah melebihi kebutuhan 1 site / tim kecil: mesin SLA di database (P0 divalidasi trigger: >50% user site internet lambat, >5 VPN, >10 task aktivasi VPN), pause/resume SLA, queue aging, auto-close per level, P3 hari kerja WIB, kategori 2 langkah dari Daily Ticket Report nyata, stok sparepart → auto-pengadaan + approval GA, kredensial remote AES-256-GCM + audit + auto-purge, Wiki SOP + Cek Mandiri + promosi solusi, laporan beban kerja tanpa peringkat, audit admin, CI + E2E tiers 1–4, caching Next 16 dengan benchmark terdokumentasi.

Risiko terbesar bukan daftar fitur berikutnya, melainkan: **adopsi, kejujuran status live, operasional pemicu SLA, dan bus factor = 1.**

## Budaya repo saat ini

Solo author (lisandimiko), commit langsung ke `main`, 0 PR, 0 issue, branch sisa `feat/password-redis`, versi package masih `0.1.0`, tanpa lisensi, repo publik. Dokumentasi rapi tetapi tertinggal dari kode. Rekomendasi budaya ke depan: branch + PR (seperti proyek Liandi lain), changelog tiap gelombang, versi dinaikkan, keputusan lisensi/visibilitas disadari manajemen.

## Temuan (urut dampak)

1. **Docs ≠ kode ≠ live.** Migrasi sampai `0033`, README & supabase/README berhenti `0031`, runbook on-premise masih `0001–0024`. `0032` besar (komentar dua arah, notifikasi in-app, wiki internal, Realtime) dan `0033` memperbaiki kesalahan `pg_catalog.greatest` dari `0032` — keduanya tanpa catatan changelog dan tanpa kepastian status live (README hanya menjamin `0020–0031` terpasang di DB live).
2. **SLA 5 menit ditopang cron yang tidak menjamin 5 menit.** Pemicu GitHub Actions `*/5` bersifat best-effort dan bisa terlambat; `vercel.json` menjalankan auto-close harian — tumpang tindih tanpa penjelasan otoritas. Kegagalan cron tidak beralarm. Angka kepatuhan SLA bisa dipengaruhi cron, bukan kinerja IT.
3. **Rate limit per IP bisa memblokir insiden massal sah.** 20 tiket/15 menit per IP; 400 user kantor kemungkinan satu IP publik (NAT). Saat internet mati, pelaporan serentak justru kena blokir.
4. **Kanal notifikasi 5, satu mungkin mati diam-diam.** Telegram, web-push, email, in-app, Realtime. Variabel VAPID wajib (`lib/web-push.ts`) tidak ada di `.env.example` → instalasi baru mengikuti panduan resmi menghasilkan web-push yang diam-diam tidak terkirim.
5. **Komentar dua arah mungkin tidak menjangkau pelapor publik.** `ticket_comments` (0032) insert hanya `authenticated`; jalur utama 400 user adalah `/lapor` tanpa login + token. Perlu verifikasi jalur token untuk komentar/kabar.
6. **On-premise masih janji, bukan kemampuan.** Compose menyediakan Postgres+Redis+app, tetapi aplikasi bergantung Supabase Auth/Storage/RLS/Realtime yang tidak ada di compose; default password lemah dan port DB/Redis terbuka ke host.
7. **Adopsi tidak terbukti dari repo.** Tidak ada angka tiket/hari via sistem vs WA/lisan, persen publik vs login, rating, defleksi Cek Mandiri. Tanpa angka ini, fitur berikutnya adalah tebakan.
8. **Kepemilikan akun & secret.** Supabase/Vercel/Upstash/Telegram/Gemini/Resend atas nama siapa? Kehilangan `REMOTE_CREDENTIAL_ENCRYPTION_KEY` = password remote aktif tak terdekripsi; kebocorannya membuka akses ke laptop karyawan. Belum ada prosedur rotasi/pemulihan tertulis yang terbukti pernah diuji.

## Yang TIDAK dibangun (dan alasannya)

- Multi-site / menghidupkan Sleman: 1 site belum terbukti adopsi.
- AI chatbot / perluasan Gemini RAG: FTS Cek Mandiri sudah ada; ukur defleksinya dulu; risiko data perusahaan ke API eksternal.
- Aplikasi mobile native: web responsif + form tanpa login cukup.
- WhatsApp bot resmi: berbayar + verifikasi bisnis; solusi prosedural lebih murah.
- CMDB/procurement/ERP/approval berjenjang: aset+stok+GA saat ini pas.
- Gamifikasi/leaderboard: bertentangan dengan workload-tanpa-peringkat.
- Microservices/multi-tenant/realtime di semua halaman/ML prioritas: skala 400 user tidak butuh.

## Pertanyaan wajib sebelum build

1. Produksi di mana, akun atas nama siapa, domain apa, migrasi 0032–0033 sudah live?
2. Adopsi nyata berapa (tiket/hari sistem vs WA), ada mandat manajemen atau inisiatif pribadi?
3. Tim IT/GA aktif berapa orang, siapa pengganti Liandi?
4. SLA P0–P3 kesepakatan resmi manajemen atau target sendiri?
5. Manajemen tahu kode publik + data di cloud? On-premise kebutuhan nyata atau opsi beku?

## Update verifikasi & F0 (8 Des 2026, setelah izin Liandi)

- Unit test **80/80 lolos**, ESLint 0 error/2 warning, typecheck gagal di checkout segar lalu lolos setelah `next typegen` (akar CI merah sejak 27 Nov 2026).
- Production build gagal dengan kredensial dummy: prerender admin membaca `settings` dari Supabase saat build; butuh env nyata terjangkau (`CRON_SECRET`, service role, dll).
- GitHub Actions SLA cron **gagal setiap run**: `CRON_BASE_URL` dan `CRON_SECRET` kosong di repo — SLA check 5-menitan dari GitHub tidak berjalan.
- `0032` UI/API komentar & notifikasi in-app belum terhubung (tabel DB + lib saja).
- F0 dikerjakan di branch lokal `docs/f0-rekonsiliasi-0033`, commit `a19f1da` (9 file): docs sinkron 0033, VAPID di `.env.example`, CI typegen, versi 0.2.0, catatan jujur cron/on-premise/build. Belum push/PR: akun GitHub Paijo (LiandiMiko) hanya punya akses pull ke `li-sandi/it-tiketing`; patch tersedia `f0-rekonsiliasi-0033.patch`.
- Hosting test dari VM: dev server jalan di port 3100 dan halaman `/`, `/lapor`, `/login` balas 200 dengan env dummy (tanpa DB asli fitur data tidak berfungsi). Tunnel publik gagal dari jaringan VM (cloudflared TLS reset, SSH tunnel reset, localtunnel timeout) sehingga belum ada link publik; screenshot halaman tersedia di `files/screenshot/`.
