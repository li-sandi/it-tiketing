---
name: saas-multitenancy
description: Membangun SaaS multi-tenant yang aman di Next.js+Supabase — isolasi tenant (RLS, FK komposit, storage, token publik, cache, cron), keanggotaan multi-organisasi, billing manual + batas paket di server, trial/tenggang/hapus tenant. Pakai untuk setiap tabel, route, query, atau fitur yang menyentuh data organisasi.
---

# SaaS Multi-Tenant

Skill ini ditulis Paijo khusus proyek ini dari PRD `docs/02-PRD.md` dan audit
penantang 14 Des 2026. Prinsip: tenant isolation, integrity, defense in depth.
Satu kebocoran antarperusahaan menghancurkan kepercayaan produk ini.

## Model tenant

- Tenant = `organizations`. User terhubung lewat `memberships`
  (user × organisasi × peran owner/admin/agent/requester). Satu email boleh
  di banyak organisasi; peran selalu di dalam organisasi, tidak ada peran global.
- Konteks organisasi aktif eksplisit di URL `/o/[slug]/...` dan diverifikasi
  server dari keanggotaan di setiap request. Slug unik, kata terlarang
  (admin/api/app/login/dll), ganti slug dibatasi, slug bekas dikarantina.
- Platform admin adalah peran terpisah (`platform_admins`), bukan membership
  super. Akses dukungan: sementara (maks 24 jam), alasan wajib, audit
  append-only, pemberitahuan admin tenant. Kredensial remote tenant tidak
  pernah terlihat platform.

## Isolasi data — checklist setiap tabel tenant

1. `organization_id` NOT NULL; unik komposit `(organization_id, id)`.
2. FK anak komposit `(organization_id, induk_id)` → induk — baris anak tidak
   bisa menunjuk induk tenant lain walau ID ditebak.
3. RLS aktif; policy SELECT/INSERT/UPDATE/DELETE berbasis helper
   `is_member(org)` / `has_role(org, ...)` satu sumber. Tabel anak
   (event/komentar/lampiran/mutasi) tidak terkecuali.
4. Mutasi sensitif lewat route handler/RPC tervalidasi; insert/update
   PostgREST langsung dicabut. Anggap setiap tabel yang terjangkau
   PostgREST sebagai permukaan publik (anon key + JWT tenant adalah senjata resmi).
5. Kolom sensitif (token, kata sandi terenkripsi) tidak ada di view peran rendah.
6. Nomor tampil (tiket) unik per organisasi, tidak membocorkan volume tenant lain.
7. Tes matriks isolasi di CI: 2 tenant × semua tabel tenant × 4 operasi ×
   (API aplikasi, PostgREST JWT A, anon key) — semua lintas tenant gagal.
   Tabel tenant baru tanpa baris matriks = PR ditolak.

## Service-role

Melewati RLS sepenuhnya: satu route lupa filter = kebocoran total.
- Inventaris semua pemakaian service-role di satu daftar yang ditinjau di PR.
- Organisasi diambil dari sesi/keanggotaan terverifikasi, tidak pernah dari
  body/query/header klien. Menerima `organization_id` dari klien untuk
  tulis = dilarang. Tes: mengubah org di body tidak membaca/memindah data lain.

## Permukaan publik per tenant

- `/o/[slug]/lapor`: sebut nama perusahaan dengan jelas. Rate limit per
  tenant + global, IP tepercaya platform (bukan `x-forwarded-for` mentah),
  CAPTCHA/Turnstile saat ambang terlampaui. Klaim "banyak terdampak" dari
  publik tidak otomatis P0.
- Lookup nomor aset: `eq()` ternormalisasi di dalam organisasi yang sama.
  `ilike` tanpa escape dilarang (celah terbukti sistem lama).
- Token status: acak panjang, di-hash di DB, terikat organisasi+tiket,
  kedaluwarsa, bisa dirotasi. Komentar internal tidak pernah tampil publik.

## Storage, cache, pencarian, cron, notifikasi

- Storage: path `org/{organization_id}/...`, policy berbasis organisasi,
  signed URL umur pendek, kuota per tenant, validasi mime/ukuran di server.
- Redis: semua key berprefiks organisasi (atau user+organisasi); batas dua
  lapis per tenant + global agar satu tenant banjir tidak menenggelamkan semua.
- FTS/autocomplete terfilter organisasi di query, bukan disaring sesudah hasil.
- Cron: satu pemicu otoritatif, heartbeat tiap run, pemrosesan per tenant
  terisolasi+berpaginasi, dedup notifikasi (org,tiket,jenis,level,penerima),
  alarm platform bila gagal/terlambat. Pemetaan kanal Telegram/email ke
  organisasi diverifikasi kode tautan sekali pakai — salah kirim antar
  perusahaan harus mustahil.

## Billing, batas paket, siklus hidup tenant

- V1 billing manual: transfer + aktivasi platform admin tercatat audit.
  Status langganan di DB ditegakkan server di setiap mutasi berbayar.
- Batas paket (agent, modul, lampiran) ditegakkan server/DB, bukan tombol
  disembunyikan. Melewati batas = tolak + pesan upgrade; data lama tidak hilang.
- Trial 14 hari Pro tanpa kartu, verifikasi email wajib (anti tenant spam).
  Habis → tenggang baca-saja 30 hari (lihat+ekspor bisa, tiket publik baru
  ditolak dengan pesan jujur) → pemberitahuan → hapus permanen DB+storage.
- Ekspor data tenant adalah hak keluar: tersedia juga di masa tenggang,
  terlingkup organisasi, tercatat audit, berbatas ukuran/frekuensi.
- Bekukan tenant penyalahgunaan: alasan tercatat + pemberitahuan owner.
- Harga dan angka batas paket adalah keputusan Liandi (PRD §6) — jangan
  mengarang angka final; pakai struktur `plans` dan nilai contoh bertanda.

## Onboarding & import

Wizard: buat org → undang anggota → import user/aset → kategori/SLA →
QR lapor. Import CSV/Excel: template, pratinjau, validasi per baris,
laporan baris gagal, idempoten (kunci alami email/nomor aset per organisasi).
Template kategori/SLA disalin saat onboarding, sesudah itu milik tenant —
mengubah template platform tidak mengubah tenant lama diam-diam.

## Anti-pattern (tolak di review)

Filter organisasi hanya di UI; `organization_id` dari klien; policy RLS
`using (true)`; tabel anak tanpa RLS; cache key global; token publik
disimpan mentah; ekspor tanpa audit; hapus tenant yang menyisakan storage;
janji SLA kontraktual ke pelanggan di v1.
