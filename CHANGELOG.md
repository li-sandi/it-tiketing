# Changelog

Seluruh perubahan signifikan pada proyek **IT Ticketing** dicatat pada berkas ini.

---

## [2026-12-27] — Password AnyDesk/UltraViewer tidak lagi diminta atau disimpan

- Form lapor publik, Buat Tiket, balasan pelapor di `/status/[token]`, dan diskusi tiket hanya meminta **ID** AnyDesk/UltraViewer. AnyDesk disetujui pengguna saat IT masuk, sedangkan password UltraViewer berganti-ganti dan ditanyakan IT saat menyambung.
- `POST /api/tiket/publik`, `/api/tiket/publik/[token]/reply`, dan `/api/tiket/remote-credentials` mengabaikan password dari klien lama. Mengirim ID baru tetap melanjutkan tiket `menunggu_user` ke `diproses`.
- `/api/tiket/[id]/remote-reveal` hanya mengembalikan ID dan foto layar; pencatatan audit tidak berubah.
- `lib/crypto.ts` dan env `REMOTE_CREDENTIAL_ENCRYPTION_KEY` dihapus karena tidak dipakai lagi. Tanpa migrasi: kolom `password_terenkripsi` dibiarkan kosong, dan pembersihan otomatisnya tetap ada.
- CI `database`: `setup-cli` memakai token bawaan GitHub supaya tidak gagal karena batas unduhan (`rate limit exceeded`).

---

## [2026-12-23] — Semua tiket ke IT dulu, IT yang memutuskan butuh barang

- Permintaan MIko: laporan headset sering cukup diberi USB to jack, jadi ganti headset/aset, tambah RAM, dan sejenisnya diputuskan IT setelah memeriksa.
- Migrasi `0046_it_putuskan_barang.sql` (**terapkan sebelum deploy app**):
  - tiket baru selalu `baru`, tanpa reservasi stok dan tanpa approval, walaupun stok kosong atau kategorinya `butuh_approval`; `categories.stock_kode` kini hanya saran barang;
  - RPC service-role `putuskan_barang_tiket` (pesan stok, atau pengadaan + approval GA) dan `batal_barang_tiket`; kolom `tickets.barang_*`; event `barang`;
  - stok keluar untuk tiket ditolak sebelum IT memutuskan atau selama GA belum menyetujui;
  - tiket yang barangnya datang kembali ke IT pemegangnya (`diproses`), bukan ke antrian;
  - tiket berjalan yang barangnya belum keluar dikembalikan ke keputusan IT.
- `BarangPanel` di halaman tiket menggantikan tombol "Ubah ke Menunggu pengadaan". Mengambil tiket tidak lagi ditahan approval atau stok.
- Penolakan GA tidak lagi menutup tiket: tiket kembali ke IT untuk solusi lain.
- Centang RAM di form lapor hanya permintaan pengecekan ke IT. Form lapor tidak lagi menampilkan jumlah stok.
- Tes: `supabase/tests/reservasi_stok.sql` ditulis ulang untuk alur ini, `actions.test.ts` (+2).

---

## [2026-12-24] — Backup database harian otomatis + alarm auto-close dan backup

- `.github/workflows/db-backup.yml` (baru): `scripts/backup-db.sh` dijalankan tiap hari 02.00 WIB dengan `pg_dump` 17, hasilnya dienkripsi GPG AES-256 (repo publik) dan disimpan sebagai artifact 14 hari. Butuh secret `SUPABASE_DB_URL` dan `BACKUP_PASSPHRASE`. Setelah sukses mencatat heartbeat `db-backup`.
- `supabase/migrations/0045_alarm_auto_close_dan_backup.sql`: dua job pg_cron baru memakai `cron_check_heartbeat`: `auto-close` (basi 40 menit) dan `db-backup` (basi 26 jam, ulang tiap 12 jam). Alarm tetap butuh secret Vault `telegram_bot_token` dan `telegram_alarm_chat_id`.
- `docs/BACKUP.md`: cara kerja backup otomatis, secret, dan cara membuka file terenkripsi.

---

## [2026-12-23] — Tiket yang pulih dari menunggu pengadaan bisa diambil lagi

- Bug live (TKT-20261223-0010): tiket yang dibuat saat stok kosong diberi `approval_status = 'menunggu'` untuk persetujuan pembelian. Setelah stok diisi dan tiket dikembalikan ke antrian, status itu tetap `menunggu` walaupun kategorinya tidak butuh approval, sehingga tombol **Ambil** ditolak dengan "masih menunggu persetujuan GA/Admin" (gerbang dari PR 11).
- Migrasi `0044_tiket_pulih_tanpa_approval_pengadaan.sql`: trigger `cek_stok_keluar_pengadaan` menghitung ulang `approval_status` saat tiket keluar dari `menunggu_pengadaan` (jadi `tidak_perlu` bila kategori tidak butuh approval dan tidak ada rekomendasi upgrade RAM). Keputusan GA yang sudah diambil tidak diubah. Tiket terbuka yang sudah tersangkut ikut dibetulkan.
- `supabase/tests/reservasi_stok.sql`: +4 uji (gagal tanpa perbaikan, lolos dengan perbaikan).

---

## [2026-12-23] — Mode gangguan massal (F2-4, audit 8 Des)

- IT/admin bisa menjadikan satu tiket **induk gangguan massal** dari halaman tiket (`InsidenMassalPanel`, `POST/DELETE /api/insiden-massal`). Status disimpan di `settings.insiden_massal`, tanpa tabel baru. Nyala dan mati dicatat di log admin.
- Selama aktif:
  - `/lapor` dan Buat Tiket menampilkan banner dengan tombol **"Saya juga terdampak"** (`POST /api/insiden-massal/terdampak`, menambah jumlah terdampak di tiket induk lewat RPC `tambah_terdampak_insiden`, batas longgar 500/15 menit per IP karena satu kantor bisa memakai satu IP);
  - laporan baru dengan kategori dan site yang sama otomatis **digabung** ke tiket induk dan tidak memicu notifikasi tiket baru;
  - laporan publik untuk gangguan itu memakai **kuota darurat** (bucket `insiden`), bukan kuota biasa per IP.
- Tiket yang sudah digabung tidak lagi muncul di antrian Baru, di angka badge Antrian IT, maupun di pengingat SLA (cukup tiket induknya). Ini juga berlaku untuk penggabungan manual.
- `supabase/migrations/0043_insiden_massal.sql`: RPC service-role saja + baris setting awal (nonaktif).
- Tes: `lib/__tests__/insiden-massal.test.ts` (7), `public-abuse-guards.test.ts` (+1), `supabase/tests/insiden_massal.sql` (4, ikut CI).

---

## [2026-12-23] — Reservasi stok sparepart (audit 8 Des, "stok tidak direservasi")

- `supabase/migrations/0042_reservasi_stok.sql`:
  - tabel `stock_reservations` (1 tiket = 1 unit; status `aktif`/`dipakai`/`dilepas`), hanya bisa dibaca GA/IT/admin dan ditulis lewat fungsi server;
  - tiket baru, klaim tiket menunggu pengadaan, dan pemulihan antrian memakai **stok bebas** (stok dikurangi reservasi aktif) dengan baris stok dikunci;
  - stok keluar tanpa reservasi tidak boleh memakan barang yang sudah dipesan tiket lain; stok keluar untuk tiket mengubah reservasinya jadi `dipakai`;
  - tiket selesai/ditutup tanpa memakai barang melepas reservasinya;
  - RPC `pulihkan_tiket_pengadaan` (service role) memulihkan tiket terlama dulu, sebanyak stok bebas.
- `app/api/stok/restore-tickets`: memakai RPC di atas, tidak lagi memulihkan semua tiket sekaligus.
- `lib/stok.ts` (`stokBebas`), `lib/data/stocks.ts`, `StokClient`: halaman stok menampilkan "Dipesan tiket" dan "Bebas"; status kosong/menipis memakai stok bebas.
- `POST /api/tiket` dan `/api/tiket/publik`: cache stok disegarkan setelah tiket bersparepart dibuat.
- Tes: `supabase/tests/reservasi_stok.sql` (16 uji, ikut CI), `stok.test.ts` (+2), mock `tier5-adversarial` disesuaikan.

---

## [2026-12-15] — Ketepatan SLA dan laporan mingguan (audit 8 Des, "Kebenaran SLA & data")

- `supabase/migrations/0041_sla_level_dedup_honest_metrics.sql`:
  - `telegram_notification_deliveries.level_key` + unik `(tiket, jenis, penerima, level_key)`; RPC `claim/finish_telegram_notification` mendapat `p_level_key` (default `''`, pemanggil lama tetap jalan).
  - `tickets.sla_resolusi_batas_awal` diisi trigger `trg_zz_catat_sla_resolusi_awal` saat insert (tiket lama di-backfill dari batas sekarang).
  - `add_working_days_wib` membaca `workdays` dari `settings.working_hours` (sebelumnya Sabtu–Minggu ditulis mati), dengan pengaman 366 hari.
- `app/api/cron/sla-check`: hanya memuat tiket yang batasnya ≤ 20 menit lagi, per halaman 500 baris, kirim paralel maksimal 5. Kunci dedup = `prioritas@batas`, jadi pengingat terkirim lagi setelah aging atau batas berubah. Aging: satu pengingat per level baru.
- `lib/laporan-metrics.ts`: kepatuhan SLA dinilai terhadap batas awal + total waktu jeda resmi, bukan batas yang sudah diundur aging/reset pengadaan.
- `app/api/cron/weekly-report` + `lib/minggu-laporan.ts` (baru): minggu ISO dan tahun/kuartal menurut WIB; tidak ditandai terkirim kalau 0 penerima berhasil (balas 502 supaya bisa diulang).
- Tes: `laporan.test.ts` (+2), `weekly-report-week.test.ts` (2), mock `cron-heartbeat.test.ts` disesuaikan.

---

## [2026-12-15] — Anti-robot di form lapor + keterbukaan pemakaian Gemini (audit 8 Des, P0 #3 dan #5)

- `lib/turnstile.ts` (baru) + `components/tiket/TurnstileWidget.tsx` (baru): Cloudflare Turnstile di `/lapor`. Aktif hanya kalau `TURNSTILE_SITE_KEY` dan `TURNSTILE_SECRET_KEY` diisi; kosong = perilaku lama. `/api/tiket/publik` memverifikasi token ke Cloudflare (gagal tertutup: Cloudflare tidak terjangkau = 503 dengan pesan jelas). Token diminta ulang setelah kirim gagal.
- `lib/redaksi-ai.ts` (baru): keluhan disaring sebelum dikirim ke Gemini (password, email, nomor HP, deret angka panjang seperti ID AnyDesk).
- Form lapor publik dan form tiket login: keterangan di bawah "Ceritakan masalahnya" bahwa isi keluhan dipakai untuk mencari panduan, termasuk lewat AI Google Gemini. Panel Cek Mandiri memberi label "Saran AI (Google Gemini), bisa keliru".
- Tes: `turnstile.test.ts` (5), `redaksi-ai.test.ts` (2).

---

## [2026-12-15] — Keamanan sedang dan operasional (audit 8 Des)

- `lib/pesan-error.ts` (baru): detail error database tidak lagi dikirim ke browser (20 tempat di API dan aksi tiket). Pesan dari fungsi database sendiri (`RAISE EXCEPTION`, kode P0001) tetap ditampilkan karena memang ditulis untuk pengguna.
- `lib/kuota-lampiran.ts` (baru): maks. 15 lampiran per tiket di `/api/tiket/lampiran`, komentar, dan balasan publik (gagal tertutup).
- `lib/push-endpoint.ts` (baru): web push hanya ke layanan push resmi (FCM, Mozilla, Apple, Windows), saat berlangganan dan saat mengirim.
- `remote-reveal`: audit "kredensial dilihat" dicatat **sebelum** kredensial dibuka; gagal mencatat = kredensial tidak ditampilkan.
- Hapus dan import CSV aset dicatat di `admin_audit_logs` (import menyimpan data lama yang ditimpa).
- `lib/retensi.ts` (baru), dijalankan cron auto-close: notifikasi dibaca > 90 hari dan semua > 180 hari dihapus, log pengiriman > 180 hari dihapus, password remote kedaluwarsa dikosongkan. Tiket, riwayat, komentar, dan audit admin tidak disentuh.
- `scripts/backup-db.sh` / `restore-db.sh`: backup data `public` + akun login terpisah, cek keutuhan + SHA-256. Restore mengosongkan lalu mengisi ulang dalam satu transaksi. `docs/BACKUP.md` (baru). Diuji di Supabase lokal.
- `docker-compose.onprem.yml`: `POSTGRES_PASSWORD` wajib diisi (tidak ada lagi password bawaan).
- Tes: `push-endpoint.test.ts` (2).

---

## [2026-12-15] — Alur tiket yang putus: approval, batal, buka ulang, serah-terima, alarm stok (audit 8 Des)

- `app/api/tiket/[id]/approval`: keputusan "ditolak" menutup tiket (status `ditutup`), mencatat event status, dan menulis komentar publik berisi alasan. Tiket tidak lagi menunggu selamanya.
- `claimTicket`: menolak tiket yang approval-nya `menunggu`/`ditolak`, dan tiket `menunggu_pengadaan` yang stoknya masih 0. Filter yang sama ada di UPDATE (anti balapan).
- Aksi baru di `app/(app)/tiket/[id]/actions.ts`:
  - `batalkanTiketOlehUser`: pembuat membatalkan tiket `baru` yang belum diambil IT;
  - `bukaUlangTiketOlehUser`: pembuat membuka lagi tiket `selesai`, yang kembali ke petugas yang sama, lalu petugas diberi notifikasi;
  - `serahkanTiket`: IT pemegang atau admin menyerahkan tiket ke IT lain, dengan event `assign`, catatan internal, dan notifikasi ke penerima.
- UI: `components/tiket/CreatorTicketActions.tsx` dan `components/tiket/HandoverForm.tsx` (baru) di kartu "Aksi Tiket".
- `lib/stok-alarm.ts` (baru): saat stok turun melewati batas minimum lewat `/api/stok/adjust`, GA dan admin diberi notifikasi (aplikasi + Telegram). Satu kali per penurunan, tidak berulang.
- Tes: `stok-alarm.test.ts` (2).

---

## [2026-12-15] — Tutup sisa jalur tulis langsung ke database (audit 8 Des, P0 #4)

- `app/api/tiket/route.ts` (baru): `POST /api/tiket` untuk pembuatan tiket oleh user login. Cek login + asal permintaan, batas 20 tiket per user per 15 menit, kategori internal hanya untuk IT/admin, site mengikuti profil, dan prioritas dihitung di server (klaim jumlah user terdampak dibatasi jumlah user site). Menulis dengan service role.
- `components/tiket/TicketForm.tsx`: form tidak lagi menulis langsung ke tabel `tickets`; memanggil `/api/tiket`. Prop `userId` dihapus.
- `supabase/migrations/0040_close_direct_ticket_and_credential_writes.sql`: cabut INSERT tiket langsung dari `authenticated` (policy "Users can create own new tickets"), cabut INSERT/UPDATE `remote_credentials` langsung oleh pemilik tiket (policy 0032 yang membolehkan isi `password_terenkripsi` teks biasa dan mengundur `kedaluwarsa_pada`), termasuk hak per kolom.
- `supabase/tests/postgrest_lockdown.sql`: 9 uji baru (insert tiket, insert/update kredensial untuk user, GA, IT). Total 40 uji lolos di Supabase lokal.

---

## [2026-12-15] — Papan "siapa sedang mengerjakan apa" di halaman lapor

- `ItQueueSummary`: angka ringkasan diganti daftar per petugas IT (role `it` selalu tampil, admin hanya kalau memegang tiket). Tiap petugas: "Task <nomor tiket>", detail disamarkan `****`, dan status (sedang dikerjakan / menunggu jawaban pelapor / dijadwalkan kunjungan / menunggu barang), maks. 5 per petugas. Petugas tanpa tiket tampil "Tidak ada tugas". Baris "Belum diambil petugas: N tiket" dan kalimat status di atasnya.
- Data publik yang ditampilkan sesuai keputusan MIko 15 Des 2026: nama petugas IT + nomor tiket + status. Tidak ada nama/kontak/ID pelapor, isi laporan, kategori, site, token, atau id. Nomor tiket tidak bisa dipakai membuka detail tiket (halaman status memakai token).
- `lib/papan-petugas.ts` (baru): `buildStaffBoard`. `lib/data/queue-summary.ts`: ambil `status, nomor_tiket, prioritas, it_id, categories(grup)` + `users(id, nama, peran)` untuk it/admin; id dipakai hanya di server.
- Popup "Coba atasi sendiri dulu" memuat kalimat status tim IT, karena popup menutupi papan saat halaman dibuka. `lib/antrian-publik.ts`: `queueHeadline`.
- Tes: `papan-petugas.test.ts` (4), `antrian-publik.test.ts` diperbarui (cek kolom sensitif dan id tidak keluar).

---

## [2026-12-15] — Antrian tiket di luar jam kerja

- `supabase/migrations/0039_antrian_luar_jam_kerja.sql`: kolom `tickets.antri_mulai`, fungsi `mulai_jam_kerja_berikutnya_wib()`, dan trigger `trg_tunda_antrian_luar_jam_kerja`. Tiket yang butuh cek hardware (kategori wajib nomor aset, dan kategorinya tidak bisa remote atau pelapor memilih onsite) yang masuk di luar 08.00–17.00 WIB, akhir pekan, atau hari libur ditahan sampai jam kerja berikutnya. Batas SLA respon/resolusi dihitung dari waktu itu. Tiket remote/internet tidak berubah. `settings.working_hours` mendapat `jam_mulai`/`jam_selesai` (default 08:00/17:00).
- `lib/antrian-jam-kerja.ts` (baru): aturan yang sama di TypeScript untuk tampilan.
- Antrian IT: bagian baru "Masuk Antrian Hari Kerja Berikutnya" (tanpa ambil cepat). Antrian Baru hanya berisi tiket yang sudah boleh dikerjakan.
- Notifikasi Telegram tiket baru menyebut kapan tiket hardware masuk antrian. Halaman status pelapor menampilkan kapan tim IT mulai menangani.
- Tes: `lib/__tests__/antrian-jam-kerja.test.ts` (13 tes, lolos TZ Asia/Jakarta dan UTC). Trigger diuji di Postgres 16 lokal (12 skenario).

## [2026-12-15] — Wajib coba atasi sendiri sebelum kirim tiket

- `/lapor`: popup "Coba atasi sendiri dulu" otomatis tampil setiap halaman dibuka (4 langkah cepat + tombol ke `/panduan`). Bisa ditutup dengan tombol silang, "Lanjut isi formulir", klik di luar popup, atau Esc.
- Tombol "Kirim Tiket" sekarang membuka popup checklist "Sebelum tiket dikirim" setelah isian lolos cek. Tiket baru dikirim setelah semua butir dicentang; checklist kosong lagi setiap kali popup dibuka. Tautan panduan di popup ini terbuka di tab baru agar isian form tidak hilang.
- `lib/cek-mandiri.ts` (baru): daftar langkah dan butir checklist + `isSelfHelpChecklistComplete`. `components/tiket/SelfHelpDialogs.tsx` (baru): kedua popup (fokus keyboard tetap di dalam popup, Esc menutup, scroll halaman dikunci).
- Gerbang ini hanya di tampilan; API `/api/tiket/publik` tidak berubah.
- Tes: `lib/__tests__/cek-mandiri.test.ts` (5 tes).

---

## [2026-12-15] — Ringkasan kesibukan tim IT di halaman lapor

- `/lapor`: kotak "Yang sedang dikerjakan tim IT" di atas formulir: jumlah tiket sedang dikerjakan, menunggu giliran, dan tertunda (menunggu konfirmasi/jadwal/barang), grup masalah yang sedang ditangani, serta jumlah gangguan mendesak (P0/P1) yang didahulukan.
- `lib/data/queue-summary.ts` (baru): query hanya `status, prioritas, categories(grup)` untuk tiket terbuka yang tidak digabung; tanpa deskripsi, nomor tiket, nama/kontak pelapor, site, atau petugas. Cache `minutes` (tag `queue-summary`).
- `lib/antrian-publik.ts` (baru): fungsi murni `summarizeQueue`. `components/public/ItQueueSummary.tsx` (baru): kalau gagal dimuat, kotak disembunyikan dan form tetap tampil.
- `lib/kategori-label.ts` (baru): label grup berbahasa awam dipindah dari `CategoryGroupSelector` agar dipakai bersama.
- Tes: `lib/__tests__/antrian-publik.test.ts` (5 tes), termasuk cek kolom sensitif tidak diambil.

---

## [2026-12-16] — Status layanan IT mengikuti jam kerja

- `lib/jam-layanan.ts`: `statusLayanan(now)` menghitung buka/off dari jam WIB (UTC+7, bukan jam server/perangkat), Senin–Jumat 08.00–17.00, plus teks kapan buka lagi.
- `components/public/StatusLayananBadge.tsx`: badge klien (beranda dirender statis), dihitung saat dibuka dan tiap menit. Off: badge abu-abu + catatan urgent tetap dilayani lewat remote.
- `app/page.tsx`: badge "Portal Layanan Aktif" yang selalu hijau diganti badge di atas; keterangan Jam Layanan IT ditambah catatan urgent via remote.
- Tes: `lib/__tests__/jam-layanan.test.ts` (5 kasus, lolos di TZ Asia/Jakarta, UTC, America/New_York). Hari libur nasional belum dihitung.

---

## [2026-12-15] — ID karyawan wajib di form Lapor

- Migrasi `0038_ticket_employee_id.sql`: kolom `tickets.pembuat_id_karyawan` dengan check format `DB` + 9 angka (bulan 01–12) + grant SELECT kolom ke `authenticated` (mengikuti pola grant per kolom dari 0037).
- `lib/karyawan.ts`: `normalizeEmployeeId` (huruf besar, buang spasi/tanda hubung, tambah `DB` bila hanya 9 angka) dan `isValidEmployeeId`. Tidak dicocokkan ke daftar karyawan (keputusan Miko).
- `/api/tiket/publik`: `idKaryawan` wajib dan harus lolos format, disimpan dalam bentuk baku ke `pembuat_id_karyawan`.
- `PublicTicketForm`: isian "ID karyawan" di samping nama (desktop) / di bawahnya (HP), validasi dengan pesan di bawah isian.
- Detail tiket (staf/approver) dan notifikasi Telegram tiket baru menampilkan ID karyawan.
- Tes: semua pembuat form tiket publik di tes unit/e2e ikut mengirim `idKaryawan`.

---

## [2026-12-15] — Halaman publik ramah karyawan awam

- `components/tiket/CategoryGroupSelector.tsx`: pemilih kategori dua langkah (tombol kelompok berbahasa awam, lalu radio kategori). Dropdown dan kode prioritas dihapus dari tampilan pelapor.
- `components/tiket/HandlingChoice.tsx` (baru): pilihan cara penanganan. Remote jadi default kalau kategori `bisa_remote`. `RemoteCredentialFields` disembunyikan saat onsite (tetap ter-mount agar lookup aset/RAM jalan), dan password/foto remote tidak dikirim saat onsite (form publik dan `TicketForm`).
- `/status/[token]?baru=1`: kotak "Tiket berhasil dikirim" + salin/bagikan tautan (Web Share). Penanda dihapus dari URL setelah tampil. Istilah awam, poin kesulitan disembunyikan, rating wajib dipilih.
- Form publik: pesan validasi tampil di bawah isian terkait dan halaman bergulir ke sana. Label kontak "Nama DingTalk, No. HP, atau email". Petunjuk nomor aset dan contoh deskripsi. `/lapor` tidak lagi menampilkan pesan error mentah.
- Beranda, header publik (menu satu baris di HP), login, `PublicTicketLookup`, `PriorityPreviewBanner`: bahasa awam. `lib/prioritas.ts`: `prioritasLabelAwam`.
- `SelfCheckPanel`: `\n` literal di artikel wiki ditampilkan sebagai baris baru.
- Tes e2e: helper `pickCategory` di `tests/e2e/helpers/paket.ts` menggantikan `selectOption("#public-category")`. Marker teks disesuaikan.

## [2026-12-15] — Admin ganti kata sandi user

- Tombol **Ganti sandi** di Kelola User (`components/admin/UserTable.tsx`).
- API `POST /api/admin/users/[id]/password`: khusus admin, cek origin, 8–72 karakter, lewat Supabase Auth admin, dicatat di `admin_audit_logs` tanpa kata sandi.
- Tes: `lib/__tests__/admin-user-password.test.ts` (5 tes).

## [2026-12-15] — F2-1 cron SLA + tutup celah peran

### Keamanan (Security)
- `supabase/migrations/0035_close_legacy_policy_escalation.sql` — menghapus policy lama di database live yang membuat user login bisa mengubah perannya sendiri jadi admin, mencabut hak tulis tabel `users` dari klien, dan menambah trigger penjaga peran. Sudah diterapkan ke live 15 Des 2026.

### Ditambahkan & Diubah (Added & Changed)
- Scope dikoreksi ke sistem internal Debito Terban. Filter `org_id` multi-tenant dilepas dari kode dan migrasi 0034 diarsipkan di `docs/saas-paket/masa-depan-saas-general/`, supaya branch bisa dideploy ke database live yang ada.
- `supabase/migrations/0036_cron_sla_heartbeat.sql` — pemicu cron SLA pindah ke `pg_cron` + `pg_net` (sla-check tiap menit, auto-close tiap 15 menit), tabel `cron_heartbeats`, dan alarm Telegram dari database kalau sla-check tidak sukses lebih dari 10 menit. Rahasia dibaca dari Supabase Vault.
- `app/api/cron/sla-check` dan `auto-close` mencatat heartbeat sukses/gagal (`lib/cron-heartbeat.ts`).
- `.github/workflows/sla-check.yml` — jadwal dihapus, tinggal pemicu manual sebagai cadangan.
- `supabase/migrations/0037_lock_postgrest_paths.sql` (F2-2) — anon tidak bisa menulis tabel apa pun lewat PostgREST, TRUNCATE dicabut dari klien, DELETE dari authenticated dicabut kecuali `push_subscriptions`, kolom `tickets.akses_token` tidak bisa dibaca klien, dan policy lama berperan `public` dipersempit ke authenticated (dua yang longgar dihapus).
- `lib/ilike.ts` (F2-5) — satu helper escape ILIKE untuk enam lokasi pencarian nomor aset, plus tes regresi yang gagal kalau ada `.ilike()` baru tanpa escape.
- `supabase/tests/postgrest_lockdown.sql` + job CI `database` — uji per peran (anon, user, GA, IT) yang dijalankan sesudah replay semua migrasi.

---

## [2026-12-14] — Pengerasan portal publik (persiapan SaaS)

### Keamanan (Security)
- `app/api/tiket/publik/route.ts` — semua tiket anonim kini memakai kuota rate limit umum per IP; klaim P0 tidak lagi membuka kuota darurat 100. Eskalasi P0 dari pelapor anonim dibatasi per IP (`RATE_LIMIT_KLAIM_P0`, default 3 per jendela); di atas batas, tiket tetap dibuat dengan prioritas default. Jumlah user terdampak dibatasi maksimal jumlah user site.
- `app/api/wiki/self-check/route.ts` — Cek Mandiri diberi rate limit pencarian (60/15 menit per IP) dan anggaran Gemini (10/15 menit per IP + batas global `GEMINI_SELF_CHECK_GLOBAL_PER_HOUR`). API key Gemini dikirim lewat header, bukan URL. Model bisa diatur via `GEMINI_MODEL` (gemini-2.0-flash sudah dimatikan Google per 1 Juni 2026).
- `lib/client-ip.ts` — IP untuk rate limit diambil dari entri `X-Forwarded-For` yang ditambahkan proxy tepercaya (`TRUSTED_PROXY_HOPS`), bukan entri pertama yang bisa dipalsukan.
- `next.config.ts` — security header dasar (HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, frame-ancestors).
- `docker-compose.onprem.yml` — port Postgres dan Redis hanya di-bind ke 127.0.0.1.

---

## [2026-12-01] — Paket 1–4 & Audit UI/UX Corporate Service Desk

### Ditambahkan & Diubah (Added & Changed)
- **Migrasi Database & Fondasi Backend (M1):**
  - `supabase/migrations/0032_two_way_comments_notifications_and_fixes.sql` & `supabase/migrations/0033_fix_greatest_and_privileges.sql` (sudah diterapkan ke Supabase live `nfpepubznnrmbrutnywl`) — tabel `ticket_comments` (komentar publik vs catatan internal IT beserta RLS & token publik), kolom `knowledge_articles.is_internal`, tabel `in_app_notifications`, serta perbaikan fungsi `handle_sla_pause` saat tiket `menunggu_pengadaan` kembali ke `baru`.
  - `lib/in-app-notifications.ts`, `lib/web-push.ts` — helper terpadu notifikasi In-App, Telegram, dan Web Push (VAPID via `web-push`).
- **Paket 1 — Komunikasi Dua Arah, Antrian Realtime, & Notifikasi In-App:**
  - `app/api/tiket/[id]/comments/route.ts`, `app/api/tiket/publik/[token]/reply/route.ts`, `app/api/tiket/publik/[token]/route.ts`, `app/api/tiket/remote-credentials/route.ts`, `app/(app)/tiket/[id]/actions.ts` — komentar dua arah (`Balasan Publik` vs `Catatan Internal IT`), dialog alasan saat mengubah status ke `menunggu_user` + notifikasi pelapor, dan pemulihan otomatis status `menunggu_user` → `diproses` (beserta resume timer SLA & notifikasi IT) ketika pelapor membalas atau memperbarui password remote.
  - `components/tiket/{TicketThread,QueueRealtimeBanner,AttachmentGallery,TicketActions,TicketBoardClient}.tsx` & `app/(app)/antrian/page.tsx` — antrian `/antrian` dengan Realtime Supabase + banner/suara opsional P0, kolom `Sisa SLA` langsung, tombol 1-klik *Ambil*, pemilih Canned Solution / Wiki SOP pada form selesai, serta integrasi `ImageDropzone` (`Ctrl+V` & drag-drop) dan `ImageLightbox` pada alur tiket.
  - `app/api/notifications/route.ts` & `components/layout/NotificationBell.tsx` — lonceng notifikasi In-App dengan badge belum terbaca & update Realtime.
- **Paket 2 — Pelacakan Publik, Riwayat Perangkat, & Panduan Mandiri (`/panduan`):**
  - `lib/recent-tickets.ts`, `components/public/PublicTicketLookup.tsx`, `app/page.tsx` — widget *Cek Status Tiket Publik* & daftar *Tiket Terakhir dari Perangkat Ini* (`localStorage`, hapus satuan/semua) serta tombol *Salin Tautan Pelacakan*.
  - `components/wiki/{PublicGuidesClient,WikiClient}.tsx`, `app/panduan/page.tsx`, `app/api/wiki/route.ts`, `app/api/wiki/[id]/route.ts` — halaman panduan publik `/panduan` (tanpa login, khusus artikel `published` dengan `!is_internal`), mode Edit Artikel inline pada `/wiki`, toggle visibilitas *Publik / Internal IT*, `ConfirmDialog` hapus artikel, dan `MarkdownSteps`.
  - `components/tiket/PublicTicketStatus.tsx` & `components/tiket/PublicTicketForm.tsx` — penyelarasan desain Corporate Service Desk penuh (tanpa gaya legacy `bg-yellow-50`/`bg-black` atau emoji dekoratif), balasan dua arah & pembaruan password remote dari `/status/[token]`, serta `ImageDropzone` + `ImageLightbox`.
- **Paket 3 — Riwayat Servis Aset, Restock Pengadaan, & Grafik Laporan:**
  - `app/api/aset/[id]/history/route.ts`, `app/api/aset/export/route.ts`, `app/api/aset/[id]/route.ts`, `components/aset/AssetClient.tsx` — drawer *Riwayat Servis* per aset, modal Edit Aset lengkap (`aktif`/`perbaikan`/`nonaktif`), dan tombol Export CSV Aset.
  - `app/api/stok/restore-tickets/route.ts` & `components/stok/StokClient.tsx` — alur tindak lanjut restock untuk mengembalikan tiket `menunggu_pengadaan` menjadi `baru` + notifikasi IT.
  - `lib/laporan-metrics.ts`, `lib/laporan.ts`, `components/laporan/{LaporanCharts,PrintReportButton}.tsx`, `app/(app)/laporan/page.tsx` — grafik SVG/CSS kepatuhan SLA per prioritas & workload IT, perbandingan delta periode sebelumnya, dan tombol Cetak / PDF (`@media print`).
- **Paket 4 — Command Palette, Profil & Web Push VAPID, serta Halaman Sistem:**
  - `app/api/search/route.ts`, `components/layout/CommandPalette.tsx`, `components/layout/AppShell.tsx`, `app/(app)/layout.tsx` — Command Palette global (`Ctrl+K`/`⌘K`), breadcrumb kontekstual, badge operasional pada sidebar (`Antrian IT`, `Stok Sparepart`), dan 7 ikon SVG terpisah pada menu Administrasi.
  - `public/sw.js`, `app/api/notifications/subscribe/route.ts`, `app/api/notifications/test/route.ts`, `components/notifications/BrowserNotificationToggle.tsx`, `components/profil/ProfilClient.tsx`, `app/(app)/profil/page.tsx` — pemisahan pengaturan personal ke `/profil` (ganti kata sandi mandiri, integrasi Telegram, dan Web Push Service Worker VAPID) serta `/dashboard` yang fokus pada metrik operasional.
  - `app/icon.svg`, `app/manifest.ts`, `app/not-found.tsx`, `app/error.tsx`, `app/(app)/error.tsx` — ikon aplikasi, web manifest, serta batas error dan halaman `404` terpadu.
- **Hardening Tier 5 & Perbaikan Keamanan / Konsistensi:**
  - `app/api/tiket/publik/[token]/reply/route.ts` — rollback atomik `remote_credentials` + Storage/DB `attachments` + `ticket_comments` pada setiap kegagalan downstream, rate limit `checkEndpointRateLimit`, serta penjagaan status tiket tertutup (`selesai`/`ditutup`) terhadap race condition.
  - `app/api/notifications/subscribe/route.ts` — eksekusi upsert `push_subscriptions` memakai `createAdminClient()` pasca-verifikasi `supabase.auth.getUser()` agar langganan ulang dan transfer kepemilikan browser bersama tidak terhalang `42501`.
  - `public/sw.js` — validasi URL relatif ketat (menolak `//evil.example.com` dan `/\...`), penjagaan payload JSON `null`/primitif/array pada event `push`, serta perbandingan `new URL(client.url).origin === self.location.origin` pada `notificationclick`.
  - `app/api/wiki/[id]/route.ts`, `app/api/search/route.ts`, `app/api/aset/[id]/history/route.ts`, `app/api/aset/lookup/route.ts`, `app/api/tiket/remote-credentials/route.ts`, `app/api/tiket/[id]/approval/route.ts`, & `app/api/stok/restore-tickets/route.ts` — validasi `category_id`/`is_internal`/`grup`/payload kosong serta status `404` saat artikel tidak ditemukan; pembersihan wildcard `_` & `"` pada pencarian serta escaping `%`/`_`/`\` pada `ilike` `nomor_aset` + pemeriksaan error query; penolakan kredensial remote pada tiket tertutup/payload kosong; penjagaan konkurensi `409` pada approval; serta batas maks. 100 ID & respons `409` pada `restore-tickets`.
  - `lib/laporan-metrics.ts`, `app/api/laporan/export/route.ts`, `lib/image-validation.ts`, `components/ui/{ImageDropzone,ImageLightbox}.tsx`, `components/layout/NotificationBell.tsx`, & `components/notifications/BrowserNotificationToggle.tsx` — label tahun `formatPeriodRange("bulanan")` mengikuti parameter `tahun`, penjagaan `Number.isFinite` agar timestamp tidak valid tidak memicu `NaN`, pembungkusan `try/catch` ekspor CSV laporan, deteksi magic-byte gambar saat `file.type === ""`, penjagaan konkurensi & umpan balik `maxFiles = 1` di `ImageDropzone`, sanitasi `src`/`tautan` & antrian sinkronisasi di `ImageLightbox`/`NotificationBell`, serta `try/catch` pemanggilan `new Notification()` pada browser seluler.
- **Pengujian (`lib/__tests__/{recent-tickets,laporan,in-app-notifications,web-push,m1-api-fixes,m6-backend-fixes,tier5-adversarial}.test.ts`, `tests/e2e/paket_tier*.test.ts`):**
  - Total 24 berkas unit test (`115` kasus uji termasuk `lib/__tests__/tier5-adversarial.test.ts`), serta suite E2E F1–F24 dan Tier 5 Adversarial (`tests/e2e/paket_tier1`–`paket_tier5_adversarial.test.ts`).

---

## [2026-11-26] — Optimasi Performa Navigasi, Cache Components, E2E & Tier-5

### Ditambahkan & Diubah (Added & Changed)
- **Arsitektur Caching, Proxy & Data Access Layer (M1):**
  - `proxy.ts` & `lib/__tests__/proxy.test.ts` — batas jaringan Node.js ringan yang melewati pemanggilan Supabase saat cookie `sb-*-auth-token` tidak ada (nol overhead untuk rute publik), memakai `supabase.auth.getClaims()` untuk validasi/refresh sesi tanpa query DB aplikasi, dan menjaga fallback aman bila env publik Supabase belum diset.
  - `lib/auth.ts` & `lib/__tests__/auth.test.ts` — DAL autentikasi terpusat menggunakan `React.cache()` + `"use cache: private"` (`stale: 60s`) untuk `getCurrentUserSession()` dan `getCurrentUserProfile()` (dengan helper internal `"use cache"` bertag `users` & `user-profile:${userId}`), serta `requireAuthUser()` (`getUser()`) ketat untuk mutasi/Server Actions.
  - `lib/settings.ts` & `lib/__tests__/settings.test.ts` — konsolidasi 4 query tabel `settings` menjadi 1 pembacaan `"use cache"` (`cacheLife("hours")`, `cacheTag("settings")`) cookie-free serta perlindungan terhadap payload `__proto__`.
  - `lib/data/{categories,sites,stocks,wiki,assets,users,schedule}.ts` & `lib/__tests__/data-cache.test.ts` — lapisan data referensi bercache (`"use cache"`, `cacheTag`, `cacheLife`) dan invalidasi `revalidateTag(..., { expire: 0 })` pada endpoint mutasi (`app/api/admin/*`, `app/api/aset*`, `app/api/stok*`, `app/api/wiki*`, `app/api/telegram/sync`).
  - `components/layout/AppShell.tsx` — tombol *Keluar* melakukan full navigation (`window.location.href = "/login"`) untuk mereset state `<Activity>` di sisi klien.
- **Shared App Shell, Partial Prerendering & Streaming (M2):**
  - `app/(app)/layout.tsx` & pemindahan seluruh rute terautentikasi ke route group `app/(app)/*` — `AppShellFrame` dipasang sekali agar sidebar dan top bar tetap menempel saat berpindah halaman tanpa double-mount di `app/(app)/admin/layout.tsx`, dengan slot dinamis di balik `<Suspense>`.
  - Penghapusan `export const instant = false` dan `await connection()` top-level, paralelisasi query (`Promise.all` / `Promise.allSettled`), streaming panel sekunder (`/tiket/[id]`, `/status/[token]` tanpa waterfall `useEffect`), penambahan `loading.tsx` di `/aset`, `/wiki`, `/lapor`, dan `/admin`, serta pemakaian `next/form` `<Form>` untuk filter soft navigation di `/tiket` dan `/laporan`.
- **Perbaikan Bug & Hardening Tier-5 (M3):**
  - `components/tiket/PublicTicketForm.tsx` & `components/tiket/TicketForm.tsx` — reset `loading` dan input form saat submit berhasil serta `useLayoutEffect` cleanup sesuai panduan `<Activity>` agar tombol submit tidak pernah tertinggal disabled `"Mengirim..."` saat kembali lewat `<Link>`.
  - `app/status/[token]/page.tsx`, `app/(app)/tiket/page.tsx`, `app/api/tiket/publik/route.ts`, `app/api/tiket/publik/[token]/route.ts`, `app/api/tiket/publik/[token]/rating/route.ts`, `app/api/tiket/remote-ids/route.ts`, dan `app/api/wiki/self-check/route.ts` — pembungkusan `createAdminClient()` dalam `try/catch` agar ketiadaan `SUPABASE_SERVICE_ROLE_KEY` merender UI error/JSON `500` (`Cache-Control: no-store`) secara anggun tanpa React error #441.
  - `lib/laporan-metrics.ts`, `app/(app)/laporan/page.tsx`, dan `app/api/laporan/export/route.ts` — validasi/normalisasi batas `tahun` (`2000–2100`) dan `kuartal` (`1–4`) mencegah `RangeError: Invalid time value`.
  - `app/api/telegram/sync/route.ts` — memindahkan `revalidateTag("user-profile:...")` dan `revalidateTag("users")` tepat setelah `redemption.result === "linked"` sebelum `kirimPesan()` agar cache tetap terinvalidasi meski API Telegram gagal.
  - `app/api/notifications/subscribe/route.ts` (`DELETE`), `app/api/stok/route.ts` (`POST`), `app/api/stok/adjust/route.ts` (`POST`), `app/api/tiket/lampiran/route.ts` (`POST`), `app/api/notif/tiket-baru/route.ts` (`POST`), `app/api/telegram/link/route.ts` (`POST`), dan `app/api/telegram/sync/route.ts` (`POST`) — penegakan pemeriksaan CSRF `Origin` (`403`) dan header `Cache-Control: no-store`.
- **Suite Pengujian E2E & Adversarial Tier-5:**
  - `vitest.e2e.config.ts` & `tests/e2e/{helpers/*,tier1-route-reachability-auth,tier2-boundary-and-errors,tier3-cross-feature-rsc-flows,tier4-browser-scenarios}.test.ts` — cakupan penuh 20 rute aplikasi, matriks proteksi 35/35 endpoint API non-cron, validasi boundary/CSRF/PPR, dan skenario browser CDP headless.
  - `lib/__tests__/actions.test.ts` & `lib/__tests__/api-hardening.test.ts` serta perluasan `auth.test.ts`, `settings.test.ts`, dan `laporan.test.ts`.

### Ringkasan Benchmark Performa (Before F1 vs After M3)
- **Klasifikasi Build (`next build`):** Rute halaman `ƒ Dynamic` turun dari `10` menjadi **`0`** (`4` `○ Static` termasuk `/lapor`, `17` `◐ Partial Prerender`).
- **Transisi Browser Headless (`/` → `/lapor`):** Cold `13.179 ms` → **`82,5 ms`** (`-99,4%`, `0` request saat klik); Warm `2.685 ms` → **`25,9 ms`** (`-99,0%`).
- **HTTP Document & RSC (`/lapor`, `/admin/pengaturan`):** Document `/lapor` cold `4.343,6 ms` → **`225,9 ms`** (`-94,8%`), warm `499,3 ms` → **`23,4 ms`** (`-95,3%`); Document `/admin/pengaturan` warm `1.092,8 ms` → **`44,7 ms`** (`-95,9%`).

---

## [2026-11-26] — Penguatan Keamanan, Audit Admin, Peningkatan UX, & CI

### Ditambahkan & Diubah (Added & Changed)
- **Keamanan & Privasi Kredensial Remote:**
  - `lib/remote-id-policy.ts` (`sanitizeRemoteLookupResult`) & `lib/__tests__/remote-ids-privacy.test.ts` — mencegah kebocoran ID statis AnyDesk/UltraViewer untuk pemanggil anonim atau pengguna non-pemilik pada `POST /api/tiket/remote-ids`, sambil mempertahankan metadata non-sensitif (`ramGb`, `assetName`, `hasSavedRemoteId`).
  - Pembatasan rate limit per endpoint (`checkEndpointRateLimit` di `lib/rate-limit.ts`) untuk `POST /api/tiket/remote-ids` (30/15 menit) dan `GET /api/aset/lookup` (60/15 menit), serta pembatasan akses `GET /api/aset/lookup` khusus staf terautentikasi (`it`, `admin`, `ga`).
  - Penautan ID statis AnyDesk/UltraViewer otomatis di sisi server (`app/api/tiket/publik/route.ts`, `app/api/tiket/remote-credentials/route.ts`) berdasarkan `nomorAset` dan `RemoteCredentialFields.tsx`.
- **Audit Log Admin & Kontrol Menu Jadwal:**
  - `supabase/migrations/0031_admin_audit_logs.sql` (sudah diterapkan ke Supabase live `nfpepubznnrmbrutnywl`) — tabel `admin_audit_logs` beserta kebijakan RLS khusus admin.
  - `lib/admin-audit.ts` (`logAdminAction`), halaman `/admin/audit` (`app/admin/audit/page.tsx`), serta pencatatan audit pada endpoint `/api/admin/kategori`, `/api/admin/sites`, `/api/admin/users/[id]`, dan `/api/admin/settings`.
  - Menu & akses `/admin/jadwal` disembunyikan secara default dan mengikuti flag `feature_flags.sleman_routing_enabled` di `AppShell.tsx`, `app/admin/layout.tsx`, dan `app/admin/page.tsx`.
- **UX Antrian, SLA, Feedback, & Skeleton Loading:**
  - `StatusBadge.tsx` — pembeda warna biru untuk prioritas `P2`.
  - `TicketBoardClient.tsx` — tabel interaktif desktop (pencarian, filter status/prioritas, pengurutan kolom) dan daftar kartu responsif untuk `/antrian` dan `/tiket`.
  - `SlaTimer.tsx` — bilah progres visual SLA pada `/tiket/[id]`.
  - `PriorityPreviewBanner.tsx` — pratinjau prioritas & target SLA langsung di `PublicTicketForm` dan `TicketForm`.
  - `app/page.tsx` — penambahan informasi jam layanan IT & cakupan bantuan di beranda.
  - `ToastProvider.tsx` & `ConfirmDialog.tsx` — notifikasi toast global di `app/layout.tsx` serta dialog konfirmasi aksesibel pada `RemoteCredentialPanel`, `UserRatingForm`, `MergeTicketPanel`, dan feedback toast pada `TicketActions`.
  - Skeleton pemuatan (`loading.tsx`) pada `/dashboard`, `/antrian`, `/tiket`, `/stok`, dan `/laporan`.
- **DevOps, CI, & Verifikasi Database:**
  - `.github/workflows/ci.yml` — workflow CI otomatis (`npm run test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` pada Node 22).
  - `scripts/verify-rls.sql` — kueri verifikasi status RLS dan jumlah policy 12 tabel inti.

---

## [2026-11-26] — Pembaruan Desain Antarmuka Corporate Service Desk

### Ditambahkan & Diubah (Added & Changed)
- **Sistem Desain & Tema Terpadu (`app/globals.css`, `app/layout.tsx`, `components/theme/ThemeToggle.tsx`):**
  - Palet warna Corporate Service Desk (netral slate + aksen biru korporat `#1D4ED8`) dengan kontras terverifikasi WCAG AA pada mode terang dan gelap, skrip inisialisasi tema tanpa *flash*, dukungan penuh `tabular-nums`, feedback tekan `:active`, fokus keyboard `:focus-visible`, serta `prefers-reduced-motion`.
- **Layout Navigasi Responsif (`components/layout/`):**
  - `AppShell.tsx` — sidebar tetap di desktop (`240px`) + drawer responsif (`Escape` & backdrop) di mobile yang memfilter menu berdasarkan peran (`Operasional`, `Inventaris & Stok`, `Administrasi`), menampilkan profil + tombol *Keluar*, serta top bar lengket berisi judul halaman & pengalih tema.
  - `PublicHeader.tsx` & `BrandMark.tsx` — header terpadu dan identitas visual untuk halaman publik (`/`, `/lapor`, `/status/[token]`, `/login`).
- **Pembaruan Halaman & Komponen:**
  - Portal utama (`/`) menampilkan tata letak asimetris dengan ringkasan target SLA layanan P0–P3.
  - Halaman `/login` dilengkapi `<label>` aksesibel dan tautan lapor cepat.
  - Seluruh halaman internal (`/dashboard`, `/tiket`, `/tiket/baru`, `/tiket/[id]`, `/antrian`, `/stok`, `/aset`, `/laporan`, `/wiki`, `/admin/*`) terintegrasi dalam `AppShell`, dengan pembaruan visual pada `StatusBadge`, `ItStatusToggle`, `CategoryGroupSelector`, `StockConsumeButton`, `PublicTicketForm`, `TicketForm`, `PublicTicketStatus`, dan `StokClient` (tanpa emoji dekoratif).
- **Paket Lanjutan Operasional (Admin Relasi Stok, Import CSV Aset, Wiki SOP Seed & Penuntasan Komponen):**
  - `supabase/migrations/0030_seed_initial_wiki_sop.sql` — seed 10 artikel SOP terpublikasi berdasarkan *Daily Ticket Report* Debito Jogja untuk mengisi basis pengetahuan `/wiki` dan fitur *Cek Mandiri*. Sudah diterapkan ke Supabase live (`nfpepubznnrmbrutnywl`).
  - `lib/aset-csv.ts`, `lib/__tests__/aset-csv.test.ts`, dan `POST /api/aset/import` — parser CSV + endpoint import massal inventaris aset (maksimal 500 baris per batch, dukungan BOM, pemisah `,`/`;`, template CSV unduhan, serta UI import pada `AssetClient`).
  - Pengelolaan relasi `stock_kode` langsung di `/admin/kategori` (`KategoriTable`, `POST /api/admin/kategori`, `PATCH /api/admin/kategori/[id]`).
  - Penuntasan gaya Corporate Service Desk pada seluruh komponen dalam (`SitesTable`, `UserTable`, `SettingsForm`, `GenerateJadwalClient`, `WikiClient`, `TicketActions`, `ApprovalActions`, `MergeTicketPanel`, `RemoteCredentialFields`, `RemoteCredentialPanel`, `SelfCheckPanel`, `SlaTimer`, `UserRatingForm`, `PromoteWikiButton`, `HubungkanTelegram`, `BrowserNotificationToggle`).

---

## [2026-11-26] — Revamp Kategori Daily Report & Stok Sparepart Auto-Pengadaan

### Ditambahkan & Diubah (Added & Changed)
- **Migrasi Database (`supabase/migrations/`):**
  - `0027_revamp_categories_daily_report.sql` — pembaruan 19 kategori IT berdasarkan *Daily Ticket Report* Debito Jogja ke 6 kelompok (`Network & VPN`, `Hardware & Periferal`, `Software & Aplikasi`, `Laptop Lifecycle & Performa`, `Akses & Keamanan`, `Internal IT`), menonaktifkan 3 kategori duplikat 0-tiket tanpa memutus FK tiket lama, serta menambahkan `Kabel Power bermasalah / ganti kabel power` dan `Headset bermasalah / ganti headset`. Kategori `tipe = 'internal'` disembunyikan dari form publik (`/lapor`, `POST /api/tiket/publik`) dan pelapor non-IT/Admin di `/tiket/baru`.
  - `0028_sparepart_stock_and_auto_procurement.sql` — tabel `inventory_stocks` & `stock_movements`, relasi `stock_kode` pada `categories` & `tickets` (untuk `ram`, `headset`, `mouse`, `kabel_power`, `charger_laptop`, plus item standar `keyboard` & `baterai_fan`), pembaruan trigger `init_ticket_asset_and_approval()` untuk auto-pengadaan (`status = 'menunggu_pengadaan'`, `sla_paused_at = now()`, `approval_status = 'menunggu'`, `estimasi_pengadaan = tanggal 1 bulan depan WIB`) saat stok kosong (`0`), trigger log event `trg_log_auto_procurement_event`, serta RPC atomik `adjust_inventory_stock()` dengan kontrol akses `ga` / `it` / `admin`.
  - `0029_harden_stock_rpc_permissions.sql` — pencabutan izin eksekusi `anon`/`PUBLIC` pada `adjust_inventory_stock()` dan `log_auto_procurement_event()`, serta validasi `auth.role() <> 'service_role' AND auth.uid() IS NULL`.
  - **Status Eksekusi Supabase Live:** Migrasi `0027`–`0029` telah diterapkan langsung ke project `nfpepubznnrmbrutnywl` dan diverifikasi.
- **Pustaka, API & UI Stok Sparepart:**
  - `lib/stok.ts` & `lib/__tests__/stok.test.ts` — evaluasi status stok, kalkulasi tanggal 1 bulan berikutnya (WIB), resolusi status awal tiket, dan 4 unit test baru.
  - `GET/POST /api/stok` dan `POST /api/stok/adjust` — endpoint baca riwayat mutasi, tambah item, dan mutasi stok atomik (dengan deteksi tiket `menunggu_pengadaan` saat restock).
  - `/stok` (`app/stok/page.tsx`, `components/stok/StokClient.tsx`) — dashboard stok sparepart untuk GA, IT, & Admin.
  - `components/tiket/StockConsumeButton.tsx` — tombol 1-klik *"Ambil 1 & Catat Pemakaian"* pada `/tiket/[id]`.
  - Pembaruan `PublicTicketForm`, `TicketForm`, `PublicTicketStatus`, `TicketActions`, `app/tiket/[id]`, `app/antrian` (seksi *Menunggu Pengadaan Sparepart*), `app/dashboard`, `app/admin`, `lib/notifikasi.ts`, `KategoriTable`, dan `WikiClient`.

---

## [2026-11-26] — Rilis Fase 0 s.d. Fase 5 (Fokus Debito Jogja)

### Ditambahkan (Added)
- **Migrasi Database (`supabase/migrations/`):**
  - `0020_debito_jogja_core_and_sla.sql` — konsolidasi site tunggal `Debito Jogja` (400 user), pengelompokan kategori (`categories.grup`), tabel `settings`, fungsi hari kerja WIB (`add_working_days_wib`), validasi penuh eskalasi prioritas di trigger `set_sla_batas()`, jeda/lanjut SLA otomatis (`handle_sla_pause`), RPC queue aging (`age_overdue_ticket`), dan RPC auto-close sesuai target SLA (`auto_close_due_tickets`).
  - `0021_remote_credentials_and_security.sql` — pembatasan akses `foto_remote` di tabel `attachments` & `storage.objects`, audit `kredensial_dilihat`, pembersihan `password_terenkripsi` saat tiket selesai/ditutup (`scrub_remote_passwords_on_complete`), serta RPC status IT manual (`set_manual_it_status`).
  - `0022_wiki_and_ticket_merge.sql` — tabel `knowledge_articles` dengan *full-text search* (trigger `knowledge_articles_search_trigger` + indeks GIN), RPC `merge_tickets`, dan trigger sinkronisasi penyelesaian tiket anak (`sync_merged_children`).
  - `0023_sleman_hardening.sql` — tabel `schedule_reminder_deliveries` untuk deduplikasi pengingat H-1 per `(site_id, tanggal, it_id)`.
  - `0024_assets_approval_multichannel.sql` — tabel inventaris `assets`, penautan otomatis aset & status approval pada `tickets` (`init_ticket_asset_and_approval`), perluasan policy baca GA pada `tickets` & `ticket_events`, serta tabel `push_subscriptions` dan `notification_logs`.
  - `0025_deactivate_non_jogja_sites.sql` — menonaktifkan sementara site selain `Debito Jogja` (`Depok`, `Jakarta`, `Sleman` diset `aktif = false`) tanpa menghapus data.
  - `0026_add_ga_user_role.sql` — memperluas constraint `users_peran_check` untuk menambahkan peran `ga`.
  - **Status Eksekusi Supabase Live:** Migrasi `0020`–`0026` telah diterapkan langsung ke project Supabase `it-ticketing` (`nfpepubznnrmbrutnywl`) dan diverifikasi melalui `list_migrations`, pemeriksaan 18 tabel & fungsi RPC, serta `get_advisors`.
- **Pustaka Inti (`lib/`):**
  - `lib/crypto.ts` — enkripsi & dekripsi AES-256-GCM (*fail-closed*) untuk password remote sementara.
  - `lib/image-validation.ts` — validasi *magic bytes* gambar (JPEG, PNG, WebP, GIF, maks 5 MB) bersama.
  - `lib/settings.ts` — pembacaan konfigurasi dinamis (`feature_flags`, `working_hours`, `rate_limit`, `weekly_report`).
  - `lib/rate-limit.ts` — rate limiter form publik dengan kuota umum (20) & darurat P0 (100) serta backend `memory` untuk on-premise.
  - `lib/remote-cleanup.ts` — pembersihan otomatis file & metadata `foto_remote` saat tiket selesai/auto-close.
  - `lib/email.ts` — pengirim email notifikasi opsional (Resend REST API atau webhook) dengan logging ke `notification_logs`.
  - `lib/laporan-metrics.ts` & `lib/laporan.ts` — agregasi beban kerja IT (urut nama, tanpa peringkat), kepatuhan SLA, dan `escapeCsvCell` anti-formula injection.
- **Endpoint API (`app/api/`):**
  - `POST /api/tiket/remote-credentials` & `POST /api/tiket/[id]/remote-reveal` — penyimpanan terenkripsi dan pembukaan kredensial/foto remote dengan audit log.
  - `POST /api/tiket/[id]/merge` — penggabungan tiket aktif serupa ke tiket induk.
  - `POST /api/tiket/[id]/approval` — keputusan approval GA/Admin (`disetujui` / `ditolak`).
  - `GET/PATCH /api/it/status` — pengelolaan status manual staf IT (`free` / `off` / `kunjungan`).
  - `GET/POST /api/wiki`, `PATCH/DELETE /api/wiki/[id]`, dan `POST /api/wiki/self-check` — manajemen Wiki SOP dan Cek Mandiri (Postgres FTS + opsional Gemini RAG).
  - `GET/POST /api/aset`, `PATCH/DELETE /api/aset/[id]`, dan `GET /api/aset/lookup` — CRUD inventaris aset & deteksi RAM.
  - `GET /api/laporan/export` — unduh laporan CSV aman.
  - `POST/DELETE /api/notifications/subscribe` — pendaftaran langganan notifikasi browser.
  - `GET /api/cron/weekly-report` — pengirim laporan mingguan Telegram otomatis.
  - `POST /api/admin/kategori`, `GET/POST /api/admin/sites`, `PATCH /api/admin/sites/[id]`, `GET/PATCH /api/admin/settings` — kontrol Admin Panel lengkap.
- **Halaman & Komponen UI (`app/`, `components/`, `public/`):**
  - Halaman baru: `/laporan`, `/wiki`, `/aset`, `/admin/sites`, `/admin/pengaturan`.
  - Komponen baru: `CategoryGroupSelector`, `RemoteCredentialPanel`, `SelfCheckPanel`, `MergeTicketPanel`, `ApprovalActions`, `PromoteWikiButton`, `ItStatusToggle`, `BrowserNotificationToggle`, dan `public/sw.js`.
- **Automasi, On-Premise & Dokumentasi:**
  - `.github/workflows/weekly-report.yml` — jadwal otomatis Jumat 14:30 WIB (07:30 UTC).
  - `Dockerfile`, `.dockerignore`, `docker-compose.onprem.yml` — kemasan container standalone + PostgreSQL 16 + Redis 7 + sidecar cron.
  - `scripts/run-migrations.mjs`, `scripts/backup-db.sh`, `scripts/restore-db.sh` — skrip migrasi, backup retensi 14 hari, dan restore drill.
  - `.env.example`, `docs/DOKUMENTASI_SISTEM.md`, `docs/RUNBOOK_ONPREM.md`.
- **Unit Test (Vitest):**
  - `vitest.config.ts` dan 5 suite test (`lib/__tests__/prioritas.test.ts`, `sla.test.ts`, `crypto.test.ts`, `tiket-status.test.ts`, `laporan.test.ts`) dengan total 16 test case.

### Diubah (Changed)
- **Konsolidasi Site:** Menggabungkan Terban dan Ngampilan menjadi satu entitas aktif **Debito Jogja** (`400` user); Sleman dipertahankan nonaktif (`aktif = false`) sampai multi-site diaktifkan kembali. Form `/lapor` dan `/tiket/baru` otomatis memilih site tunggal aktif.
- **Form Pelaporan & Kredensial Remote:** Menambahkan pilihan 2 langkah berdasarkan kelompok kategori (`grup`), auto-fill ID statis AnyDesk/UV, input password terenkripsi sementara, upload foto/screenshot AnyDesk/UV, serta banner rekomendasi Upgrade RAM jika aset terdeteksi memiliki RAM ≤4 GB.
- **Mesin SLA, Cron & Notifikasi:**
  - SLA P3 menggunakan 1 hari kerja WIB (melewati Sabtu–Minggu dan hari libur di `settings`).
  - `.github/workflows/sla-check.yml` kini memanggil `/api/cron/sla-check` (termasuk queue aging) dan `/api/cron/auto-close` (mengikuti SLA tiap level prioritas) setiap 5 menit.
  - `/admin/kategori`, `/admin/users` (dukungan peran `ga`), `/admin/jadwal`, `/dashboard`, `/antrian`, `/tiket`, dan `/tiket/[id]` diperbarui sesuai fitur baru.
  - `next.config.ts` mendukung `BUILD_STANDALONE=true` untuk build Docker on-premise.

### Diperbaiki (Fixed)
- Menampilkan `pembuat_nama` dan `pembuat_kontak` pelapor publik pada halaman detail tiket `/tiket/[id]`.
- Menghentikan `SlaTimer` pada status `menunggu_pengadaan` dan menambahkan jeda/lanjut SLA resolusi di database.
- Memperbaiki `notifP0Broadcast` agar mengirim broadcast untuk **semua tiket `P0`**, termasuk permintaan `Aktivasi / non-aktivasi VPN` (>10 task).
- Memperbaiki deduplikasi pengingat H-1 kunjungan Sleman per `(site_id, tanggal, it_id)` dan menampilkan `kunjungan_pada` pada `/status/[token]`.

### Dihapus (Removed)
- Menghapus branch lokal usang `feat/password-redis` (`5d417c9`).
- Menghapus hardcode nama petugas `"Miko"` dan `"Fuad"` pada generator jadwal (`/api/admin/generate-jadwal` & `GenerateJadwalClient.tsx`) dan menggantinya dengan pemilihan dinamis staf IT dari database.

---

## [2026-10] — Riwayat Awal (MVP & Routing, Migrasi `0001`–`0019`)

- `0001`–`0004`: Skema dasar, seed kategori & site, trigger nomor tiket/SLA, dan RLS policies.
- `0005`–`0008`: Tautan akun Telegram sekali pakai, audit pengiriman notifikasi, cron SLA warning, dan auto-close atomik.
- `0009`–`0013`: Bucket privat `ticket-attachments`, upload tervalidasi server, rating & penutupan tiket login maupun publik via token rahasia.
- `0014`–`0019`: Penghapusan site Kota Baru, jadwal & routing kunjungan Sleman, jumlah task VPN, status IT otomatis, poin kesulitan & catatan solusi, serta pembatasan baca `ticket_events`.
