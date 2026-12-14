# ERD & Pecahan Fase — SaaS Multi-Tenant IT+GA (v1)

Pasangan `06-FLOW-SAAS-MULTITENANT.md` + `07-PRD-SAAS-MULTITENANT.md`.
Stack: Next.js + Supabase (Postgres/RLS/Auth/Storage) + Redis (rate limit/cache).
Prinsip data: **tenant isolation, integrity, defense in depth** — standar yang
sama yang Liandi tetapkan untuk MyKeuGuech, diterapkan ke produk ini.

## 1. Peta kelas data (wajib lengkap sebelum coding)

Setiap tabel/setting existing (`03-ERD-DAN-FASE.md`) diklasifikasikan.
Tabel yang tidak terpetakan tidak boleh disentuh Claude Code.

| Existing | Kelas baru | Nasib |
|---|---|---|
| `sites` (Jogja/Sleman) | — | Dihapus sebagai sumbu; diganti `organizations`. Multi-cabang dalam tenant = non-goal v1 |
| `users` + peran global | Platform (identitas) + tenant (peran) | Pecah: `profiles` (identitas login) + `memberships` (user×org×peran) |
| `tickets`, `ticket_events`, `ticket_comments`, `attachments`, rating | Tenant | + `organization_id`, FK komposit, RLS keanggotaan |
| `categories` | Template → tenant | Template platform disalin saat onboarding; sesudah itu milik tenant |
| `assets`, `inventory_stocks`, `stock_movements` | Tenant | + `organization_id`; nomor aset unik per organisasi, bukan global |
| `knowledge_articles` | Tenant (Pro) | Artikel manual saja; FTS terfilter organisasi |
| `settings` global (flag, hari libur, rate limit, weekly) | Pecah | Pengaturan tenant → `organization_settings`; flag platform → `platform_settings`; rate limit → konfigurasi platform + kuota per tenant |
| `admin_audit_logs` | Pecah | `tenant_audit_logs` (terlihat admin tenant) + `platform_audit_logs` (operator, tidak bisa dihapus operator) |
| `push_subscriptions`, `notification_logs`, Telegram link | Tenant | Terikat user+organisasi; web-push non-goal v1 (tabel tidak dibawa) |
| `it_schedule`, `schedule_reminder_deliveries` (Sleman nonaktif) | — | Tidak dibawa ke v1 |
| Kredensial remote terenkripsi | Tenant, sensitif khusus | Kolom terpisah, akses hanya agent berhak + audit, platform tidak pernah |
| Bucket lampiran | Tenant | Path `org/{organization_id}/...` + policy storage |

## 2. Entitas inti v1

Platform:
- `profiles` (id = auth user, nama, email) — identitas saja, tanpa peran.
- `organizations` (id, nama, slug unik, status: trial/active/grace/frozen/deleted,
  zona_waktu, dibuat_pada, dihapus_pada) — slug terkarantina sesudah hapus.
- `memberships` (organization_id, user_id, peran: owner/admin/agent/requester,
  departemen agent: it/ga/umum, status undangan/aktif) — unik (org,user).
- `invitations` (org, email, peran, token_hash, kedaluwarsa, dipakai_pada).
- `plans` (kode starter/pro, batas: agent, lampiran_mb, modul jsonb) — angka
  final MENUNGGU LIANDI, struktur terkunci.
- `subscriptions` (org, plan, status trial/active/grace/cancelled,
  periode_mulai/akhir, bukti transfer ref, diaktifkan_oleh) — billing manual.
- `platform_admins` (user_id) — terpisah total dari memberships.
- `support_access_grants` (org, platform_admin, alasan, mulai, berakhir) +
  `platform_audit_logs` (aksi, aktor, org sasaran, alasan, waktu) append-only.
- `cron_heartbeats` (job, mulai, selesai, hasil, ringkasan per tenant).
- `templates` kategori/SLA bawaan platform (disalin, bukan dirujuk langsung).

Tenant (semua: `organization_id` NOT NULL, unik komposit `(organization_id,id)`,
FK anak komposit `(organization_id, induk_id)`, RLS keanggotaan):
- `organization_settings` (nama tampil, kontak darurat, lapor publik aktif,
  fitur kredensial remote aktif, jam kerja, masa auto-close, kanal notifikasi).
- `categories` (grup, nama, departemen tujuan, aktif, urutan).
- `sla_policies` (prioritas P0–P3, menit respon, menit resolusi, hitung jam kerja).
- `holidays` (tanggal, nama) per organisasi.
- `tickets` (nomor tampil per org, kategori, judul, deskripsi, status,
  prioritas, pelapor nama/kontak/requester_id, aset_id, penanggung jawab
  membership, tenggat respon/resolusi, pause, approval_status, induk_id
  untuk duplikat/insiden, rating).
- `ticket_events` (jenis, aktor, dari→ke, alasan) append-only.
- `ticket_comments` (publik/internal, penulis membership atau token publik).
- `public_tokens` (tiket, token_hash, kedaluwarsa, dicabut_pada) — token mentah
  tidak pernah disimpan.
- `attachments` (tiket/komentar, path storage, nama, mime, ukuran, pengunggah).
- `assets` (nomor aset unik per org, nama, pemilik, lokasi, kondisi, garansi
  sampai, lisensi catatan) + riwayat lewat tickets.aset_id.
- `inventory_stocks` + `stock_movements` + reservasi stok per tiket.
- `knowledge_articles` (judul, isi markdown, kategori, terbit) — Pro.
- `notification_outbox` (org, tiket, jenis, level, penerima, kanal, status,
  dedup unik (org,tiket,jenis,level,penerima)).
- `channel_links` (org, kanal telegram/email, tujuan terverifikasi, kode tautan hash).
- `tenant_audit_logs` (aksi sensitif: peran berubah, kredensial dibuka,
  ekspor, pengaturan berubah, billing).
- `import_jobs` (org, jenis user/aset, berkas ref, hasil per baris, idempotensi kunci).
- `incidents` (org, judul, status, tiket induk, jumlah terdampak) — insiden massal.
- `remote_credentials` (tiket, anydesk_uv_id, kata sandi terenkripsi
  AES-256-GCM, kedaluwarsa, terhapus_pada) — akses paling sempit, audit tiap buka.

Aturan data yang mengikat:
1. RLS aktif di semua tabel tenant + policy per operasi; helper
   `is_member(org)`, `has_role(org, peran...)` satu sumber, dites matriks isolasi.
2. Insert/update langsung via PostgREST pada tabel sensitif dicabut; mutasi
   lewat route handler/RPC tervalidasi. Kolom sensitif tidak ada di view peran rendah.
3. Nomor tampil tiket unik per organisasi (urutan per org), bukan bocor volume tenant lain.
4. Waktu disimpan UTC; jam kerja/hari libur/zona waktu per organisasi diterapkan
   di perhitungan SLA; tes lolos TZ Asia/Jakarta + UTC.
5. Hapus organisasi = hapus berjenjang semua baris tenant + objek storage;
   platform_audit_logs mempertahankan catatan penghapusan tanpa isi tenant.
6. Migrasi aditif bernomor; status live dicatat README+CHANGELOG di PR yang sama.
   Bila repo baru bersih (usulan PRD §6), skema v1 ditulis segar dari ERD ini —
   bukan menambal 0033 — dan kode existing diporting selektif per fase.

## 3. Pecahan fase development

Satu fase selesai + terverifikasi dulu baru lanjut. Branch+PR tiap fase,
merge hanya instruksi Liandi, audit kode+visual sesudah tiap fase yang
menyentuh UI, changelog di PR yang sama. Flow/PRD/ERD terbukti salah di
tengah jalan → berhenti, lapor Liandi, jangan re-plan diam-diam.

### Fase 0 — Gerbang fondasi & kerangka tenant
Deliverable: repo+CI (tes jalan di CI), skema organisasi/memberships/peran,
RLS + helper, matriks isolasi tenant otomatis, penutupan 5 P0 sebagai pola
(lookup aset eq, rate limit 2 lapis + IP tepercaya, cabut PostgREST langsung,
cron+heartbeat+alarm, tanpa self-check berbayar).
Verifikasi: PRD §9.1–9.3 hijau di CI; signup publik masih tertutup.

### Fase 1 — Akun, organisasi, onboarding
Deliverable: daftar+verifikasi email, buat organisasi+slug, trial, wizard
onboarding, undangan anggota, ganti organisasi, pengaturan dasar tenant.
Verifikasi: §9.7 (daftar→organisasi siap tanpa dashboard Supabase);
slug terlarang/bentrok tertangani; user multi-organisasi terisolasi.

### Fase 2 — Tiketing inti + jalur publik
Deliverable: `/o/[slug]/lapor`, token status+komentar dua arah, antrian,
claim/pause/serah-terima/gabung/reopen/rating/auto-close, kategori template,
SLA preset+jam kerja tenant, insiden massal.
Verifikasi: §9.2, §9.5, §9.11; simulasi banjir publik + 50 laporan serentak
satu tenant tidak memblokir tenant lain; audit visual lapor/status/antrian.

### Fase 3 — Aset, stok, approval, kredensial remote, dashboard
Deliverable: aset+riwayat, stok+alarm+reservasi, approval pengadaan yang
menggerakkan tiket, kredensial remote opsional teraudit, dashboard atasan,
KB SOP sederhana (Pro), notifikasi satu kanal + outbox dedup + laporan mingguan.
Verifikasi: §9.4, §9.8; approval ditolak tidak menggantung; kredensial
kedaluwarsa terhapus otomatis; angka dashboard = angka antrian; audit visual.

### Fase 4 — Import/ekspor, billing manual, batas paket
Deliverable: import CSV/Excel user+aset, ekspor tenant, halaman paket+
instruksi transfer, aktivasi platform admin, plan limits server, trial→
tenggang→hapus organisasi, bekukan tenant, akses dukungan teraudit.
Verifikasi: §9.6, §9.7, §9.9; downgrade/tenggang tanpa kehilangan data.

### Fase 5 — Kesiapan jualan & operasional
Deliverable: landing+harga, privasi+syarat, halaman keamanan satu lembar,
backup (DB+storage) + restore drill tercatat, observability+alarm+status
sederhana, batas biaya per tenant + titik upgrade infrastruktur tertulis,
jam dukungan tertulis, audit keamanan menyeluruh + audit visual semua halaman.
Verifikasi: restore drill lolos di lingkungan uji; gerbang §3 PRD terpenuhi
penuh; keputusan MENUNGGU LIANDI yang menghalangi jualan sudah dijawab.

### Fase 6 — Pilot tertutup
Deliverable: 3–5 tenant pilot concierge, QR fisik, ukur adopsi mingguan
(tiket via sistem vs WA), catat angka sebelum/sesudah, perbaiki dari data.
Verifikasi: kriteria sukses PRD §11 dinilai jujur; signup publik hanya dibuka
sesudah pilot + gerbang fondasi terbukti, atas instruksi Liandi.

## 4. Yang diserahkan ke Claude Code

Baca berurutan: `06` flow, `07` PRD, `08` ERD+ fase ini, lalu `04` audit P0
dan `05` paket skill/pagar. Kerjakan Fase 0 dulu; berhenti di tiap gerbang
fase dengan bukti tes. Keputusan bertanda MENUNGGU LIANDI di PRD §6 tidak
boleh ditebak — tanyakan lewat Liandi/Paijo.
