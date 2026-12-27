# Dokumentasi Sistem IT Ticketing (Terverifikasi)

Repo: `li-sandi/it-tiketing` · Fokus operasional: **Debito Jogja** (1 entitas site aktif, 400 user).

---

## 1. Ringkasan & Ruang Lingkup

Sistem tiket internal untuk tim IT yang menggantikan pelaporan chat/lisan agar seluruh gangguan, permintaan, SLA, beban kerja, dan dokumentasi solusi tercatat terstruktur.

- **Site Aktif:** `Debito Jogja` (`jumlah_user = 400`, `punya_it = true`). Penggabungan dari Terban & Ngampilan dilakukan di migrasi `0020`.
- **Site Non-Aktif (Siap Multi-Site):** `Sleman` tetap tersimpan di database dengan `aktif = false` dan `feature_flags.sleman_routing_enabled = false`. Dapat diaktifkan kembali kapan saja lewat `/admin/sites` dan `/admin/pengaturan`.

---

## 2. Peran Pengguna

| Peran | Hak Akses Utama |
|---|---|
| Publik (tanpa login) | Membuat tiket di `/lapor`, membaca `/panduan`, melacak di `/`, memantau status, membalas komentar, memperbarui password remote & memberi rating di `/status/[token]` |
| `user` | Membuat tiket di `/tiket/baru`, melihat `/tiket` & `/profil` (password/Telegram/Web Push), membaca `/wiki`, berkomentar di tiket sendiri & memberi rating |
| `it` | Semua hak `user` + `/antrian` (Realtime, 1-klik *Ambil*, `Sisa SLA`), mengambil & mengerjakan tiket, komentar publik/internal IT, Canned Solution, mengubah status IT (`free`/`off`), membuka kredensial & foto remote, mengakses `/laporan` (grafik & Cetak/PDF), `/wiki` (kelola publik/internal), `/aset` (riwayat servis, edit, export CSV), `/stok` (restock pengadaan), dan merge tiket |
| `ga` | Mengakses `/aset`, `/stok` (restock pengadaan), `/profil`, meninjau tiket berstatus `approval_status = 'menunggu'`, dan memutuskan approval (Setujui/Tolak) |
| `admin` | Seluruh hak operasional + `/admin` (Kategori, Site, User, Aset, Jadwal, Pengaturan, Audit Log) |

---

## 3. Aturan Bisnis & SLA

### 3.1 Kelompok Kategori, Prioritas, & Stok Sparepart
Pelapor memilih **Kelompok Kategori** (`Network & VPN`, `Hardware & Periferal`, `Software & Aplikasi`, `Laptop Lifecycle & Performa`, `Akses & Keamanan`; kelompok `Internal IT` hanya tampil untuk IT/Admin), lalu memilih **Jenis Masalah** di dalamnya:
- **Stok Sparepart & Auto-Pengadaan (`inventory_stocks`, `0028`):** Kategori terhubung (`Upgrade RAM`, `Headset`, `Mouse`, `Kabel Power`, `Charger Laptop`) hanya menjadi saran barang. Semua tiket masuk `baru` ke antrian IT. Setelah memeriksa, IT pemegang tiket memutuskan lewat panel *Perlu barang?* (RPC `putuskan_barang_tiket`, `0046`): stok bebas ada = 1 unit dipesan; stok kosong atau barang di luar daftar = `menunggu_pengadaan`, SLA dijeda, `approval_status = 'menunggu'`, estimasi tanggal 1 bulan depan (WIB). IT bisa membatalkan; penolakan GA mengembalikan tiket ke IT. Halaman `/stok` dikelola GA, IT, dan Admin.
- **Kenaikan otomatis ke P0 (divalidasi server & trigger DB `set_sla_batas`):**
  - *Internet lambat*: `jumlah_user_terdampak / sites.jumlah_user > 0.5` (> 200 user untuk Debito Jogja 400 user) → `P0`
  - *Masalah VPN*: `jumlah_user_terdampak > 5` → `P0`
  - *Aktivasi / non-aktivasi VPN*: `jumlah_task > 10` → `P0`, `<= 10` → `P1`

### 3.2 Target SLA, Jeda, Aging, & Auto-Close
| Prioritas | SLA Respon | SLA Resolusi & Auto-Close | Ambang Peringatan |
|---|---|---|---|
| `P0` | 5 menit | 30 menit | 2 menit |
| `P1` | 15 menit | 2 jam | 5 menit |
| `P2` | 30 menit | 4 jam | 15 menit |
| `P3` | 2 jam | 1 hari kerja (WIB, lewati Sabtu–Minggu & daftar libur di `settings.working_hours`) | 15 menit |

- **Pause / Resume SLA & Komunikasi Dua Arah (`0032`, `0033`):** Saat tiket berpindah dari `diproses` ke `menunggu_user` (dengan alasan publik/template), `menunggu_pengadaan`, atau `dijadwalkan_kunjungan`, timer SLA berhenti dan `sla_paused_at` dicatat. Saat pelapor membalas melalui `/status/[token]` atau `/tiket/[id]` maupun memperbarui ID remote, tiket berstatus `menunggu_user` otomatis kembali ke `diproses` (timer SLA berjalan lagi dan IT diberitahu). Pasca-restock di `/stok`, tombol tindak lanjut mengembalikan tiket `menunggu_pengadaan` ke IT pemegangnya (`diproses`). Komentar tersimpan di `ticket_comments` dengan visibilitas *Balasan Publik* vs *Catatan Internal IT*.
- **Panduan Mandiri, Pelacakan Publik, Profil & Navigasi Operasional:** Beranda (`/`) menyediakan *Cek Status Tiket Publik* dan daftar *Tiket Terakhir dari Perangkat Ini* (`localStorage`), sementara `/panduan` menampilkan artikel SOP terpublikasi non-internal (`!is_internal`) tanpa login. Pengaturan personal (ganti password, Telegram, Web Push VAPID `/sw.js`) ditempatkan di `/profil`, sedangkan top bar terautentikasi menyediakan Command Palette global (`Ctrl+K`/`⌘K`) dan lonceng notifikasi `in_app_notifications` Realtime.
- **Queue Aging (`age_overdue_ticket`):** Tiap 5 menit di `/api/cron/sla-check`, tiket `baru` yang melewati `sla_respon_batas` naik satu level (`P3→P2→P1→P0`), mencatat event `aging`, dan mengirim notifikasi `sla_aging`.
- **Auto-Close Sesuai Target SLA (`auto_close_due_tickets`):** Tiket `selesai` yang belum dikonfirmasi pelapor ditutup otomatis sesuai SLA resolusi masing-masing prioritas, membersihkan foto remote (`foto_remote`), dan mengirim notifikasi `auto_close`.

### 3.3 Kredensial Remote (AnyDesk & UltraViewer)
- **ID Statis (`anydesk_id`, `uv_id`):** Diisi otomatis di sisi server (`POST /api/tiket/publik`, `POST /api/tiket/remote-credentials`) berdasarkan `nomor_aset` dari tabel `assets`. Pemanggil anonim pada `POST /api/tiket/remote-ids` hanya menerima status ketersediaan (`hasSavedRemoteId`) tanpa membuka ID statis, sedangkan `GET /api/aset/lookup` hanya terbuka untuk staf `it`/`admin`/`ga`.
- **Tanpa Password, Foto Layar Remote:** Password AnyDesk/UltraViewer tidak diminta dan tidak disimpan: AnyDesk disetujui pengguna saat IT masuk, password UltraViewer berganti-ganti sehingga ditanyakan IT langsung saat menyambung. Kolom lama `password_terenkripsi` masih ada di tabel tetapi tidak lagi diisi. Foto layar remote (`jenis = 'foto_remote'`) hanya dapat diakses pembuat tiket, IT pemegang tiket, dan Admin melalui `/api/tiket/[id]/remote-reveal` (mencatat event `kredensial_dilihat`) dan terhapus otomatis dari storage saat tiket selesai/ditutup.

### 3.4 Audit Admin & Penjadwalan Multi-Site
- Perubahan kategori, site, peran user, dan pengaturan sistem dicatat ke tabel `admin_audit_logs` (`0031_admin_audit_logs.sql`) dan dapat ditinjau di `/admin/audit`.
- Menu `/admin/jadwal` otomatis disembunyikan selama `feature_flags.sleman_routing_enabled = false`.

### 3.5 Arsitektur Navigasi, Caching, & Keamanan Sesi (Next.js 16)
- **`cacheComponents: true` & `partialPrefetching: true` (`next.config.ts`):** Seluruh rute publik statis (`/`, `/lapor`, `/login`) di-prerender penuh (`○ Static`), sementara seluruh rute terautentikasi di `app/(app)/*` dan `/status/[token]` menggunakan Partial Prerendering (`◐ Partial Prerender`) dengan App Shell bersama serta streaming `<Suspense>` sehingga tidak ada halaman `ƒ Dynamic`.
- **Shared App Shell & Streaming (`app/(app)/layout.tsx`, `loading.tsx`, `next/form`):** `AppShellFrame` dipasang satu kali di `app/(app)/layout.tsx` (sidebar & top bar tetap menempel saat berpindah rute, sementara `app/(app)/admin/layout.tsx` hanya menegakkan otorisasi `admin` tanpa memasang ulang `AppShell`). Slot profil/navigasi serta konten dinamis diletakkan di dalam `<Suspense>` fokus, dilengkapi skeleton `loading.tsx` dan `next/form` `<Form>` untuk filter tanpa full reload di `/tiket` dan `/laporan`.
- **Isolasi Sesi `proxy.ts` & `@supabase/ssr`:** `proxy.ts` berjalan di runtime Node.js, melewati `createServerClient()` bila tidak ada cookie `sb-*-auth-token` (nol overhead pada rute publik), hanya memanggil `supabase.auth.getClaims()` tanpa query DB aplikasi, dan fallback aman ke `NextResponse.next()` jika variabel env publik Supabase belum diset.
- **Lapisan Caching Bertingkat (`"use cache: private"` vs `"use cache"`):**
  - `lib/auth.ts`: `getCurrentUserSession()` dan `getCurrentUserProfile()` memakai `React.cache()` + `"use cache: private"` (`cacheLife({ stale: 60, revalidate: 60, expire: 300 })`, sehingga data sesi tidak pernah masuk cache server bersama) serta meneruskan `userId` ke helper unexported `"use cache"` bertag `users` dan `user-profile:${userId}`. Server Actions dan mutasi sensitif tetap memakai `requireAuthUser()` (`supabase.auth.getUser()` langsung).
  - `lib/settings.ts` & `lib/data/*`: Data referensi (`settings`, `categories`, `sites`, `inventory_stocks`, `knowledge_articles`, `assets`, `users`, `it_schedule`) dibaca dengan client admin cookie-free di dalam `"use cache"` + `cacheLife` + `cacheTag`, lalu diinvalidasi oleh Route Handlers mutasi lewat `revalidateTag(tag, { expire: 0 })` (atau `updateTag` di Server Actions).
- **Manajemen State `<Activity>` & Hardening Boundary:** Logout di `AppShell.tsx` menggunakan `window.location.href = "/login"` agar seluruh state React `<Activity>` terhapus bersih; `PublicTicketForm.tsx` dan `TicketForm.tsx` mereset `loading` serta input form saat submit berhasil maupun lewat `useLayoutEffect` cleanup; route `/status/[token]`, `/tiket`, serta endpoint publik/mutasi menjaga error env/batas parameter (`tahun` `2000–2100`, `kuartal` `1–4`) serta validasi CSRF `Origin` (`403`) + `Cache-Control: no-store`.

---

## 4. Endpoint API Utama

| Metode & Path | Akses | Fungsi |
|---|---|---|
| `POST /api/tiket/publik` | Publik (rate limit 20 umum / 100 P0 darurat per 15 menit) | Pembuatan tiket publik + enkripsi password + upload foto masalah & foto remote |
| `POST /api/tiket/remote-ids` | Publik / Login / Token | Lookup RAM & nama perangkat aset; ID AnyDesk/UV hanya dikembalikan bagi staf, pemilik tiket, atau pemegang token valid (rate limit 30/15m) |
| `POST /api/tiket/remote-credentials` | Login (pembuat tiket) | Simpan ID & password remote terenkripsi + auto-link aset |
| `POST /api/tiket/[id]/remote-reveal` | IT pemegang tiket / Admin | Dekripsi password, URL bertanda tangan foto remote, catat audit `kredensial_dilihat` |
| `GET/POST /api/tiket/[id]/comments` | Pembuat / IT / Admin (`isInternal` khusus IT/Admin) | Membaca & mengirim komentar dua arah; balasan pembuat memulihkan `menunggu_user` → `diproses` |
| `POST /api/tiket/publik/[token]/reply` | Pemegang token tiket publik | Balasan komentar publik + opsional pembaruan password remote terenkripsi & resume `menunggu_user` |
| `POST /api/tiket/publik/[token]/rating` | Pemegang token tiket publik | Penutupan tiket berstatus `selesai` oleh pelapor publik beserta pemberian rating `1–5` via RPC `close_public_ticket` |
| `POST /api/tiket/[id]/merge` | IT / Admin | Gabungkan tiket serupa ke tiket induk via RPC `merge_tickets` |
| `POST /api/tiket/[id]/approval` | GA / Admin | Keputusan persetujuan (`disetujui` / `ditolak`) |
| `GET/PATCH /api/it/status` | IT / Admin | Ubah status ketersediaan manual (`free`, `off`, `kunjungan`) |
| `GET/PATCH /api/notifications` | Login | Daftar notifikasi In-App terbaru + jumlah belum terbaca & tandai sudah dibaca |
| `GET/POST/DELETE /api/notifications/subscribe`, `POST /api/notifications/test` | Login | Status kunci VAPID publik, simpan/hapus langganan Web Push (`/sw.js`), & kirim uji push |
| `GET /api/search` | Login (scoped per peran) | Pencarian global Command Palette (`Ctrl+K`/`⌘K`) lintas tiket, aset, dan Wiki SOP |
| `GET/POST /api/wiki`, `PATCH/DELETE /api/wiki/[id]` | Login (`GET`) / IT & Admin (tulis) | Pengelolaan Wiki / SOP termasuk visibilitas `is_internal` |
| `POST /api/wiki/self-check` | Publik / Login | Pencarian SOP & ringkasan RAG sebelum kirim tiket |
| `GET/POST /api/aset`, `PATCH/DELETE /api/aset/[id]` | IT / Admin / GA | Inventaris aset & deteksi kandidat upgrade RAM ≤4 GB |
| `GET /api/aset/[id]/history`, `GET /api/aset/export` | IT / Admin / GA | Riwayat tiket servis per aset & export CSV aset |
| `GET /api/aset/lookup` | IT / Admin / GA | Pencarian cepat aset per nomor aset (rate limit 60/15m) |
| `POST /api/aset/import` | IT / Admin / GA | Import massal data aset via CSV (maks. 500 baris per batch, upsert by `nomor_aset`) |
| `GET/POST /api/stok`, `POST /api/stok/adjust`, `POST /api/stok/restore-tickets` | GA / IT / Admin | Manajemen stok sparepart, mutasi stok, & pemulihan tiket `menunggu_pengadaan` pasca-restock |
| `GET /api/laporan/export` | IT / Admin | Unduh CSV laporan tiket & SLA |
| `GET /api/cron/sla-check` | `CRON_SECRET` | Peringatan SLA & queue aging tiap 5 menit |
| `GET /api/cron/auto-close` | `CRON_SECRET` | Auto-close sesuai target SLA tiap 5 menit |
| `GET /api/cron/weekly-report` | `CRON_SECRET` | Laporan mingguan Telegram (Jumat 14:30 WIB) |
| `GET /api/cron/kunjungan-sleman` | `CRON_SECRET` | Pengingat H-1 kunjungan & peringatan jadwal hampir habis |
| `POST /api/admin/kategori`, `PATCH /api/admin/kategori/[id]` | Admin | Tambah & edit kategori |
| `GET/POST /api/admin/sites`, `PATCH /api/admin/sites/[id]` | Admin | Kelola site & jumlah user |
| `GET/PATCH /api/admin/settings` | Admin | Feature flags, hari libur, rate limit, weekly report |
| `POST /api/admin/generate-jadwal` | Admin | Generator jadwal 8 minggu dinamis untuk staf IT terpilih |

---

## 5. Pengujian & Verifikasi

- **Unit test:** `npm run test` (Vitest pada `lib/__tests__/*.test.ts`, 24 berkas / 115 kasus uji, mencakup DAL caching, `proxy.ts`, `auth.ts`, `settings.ts`, `actions.ts`, hardening API & Tier 5 adversarial, SLA, prioritas, CSV, `recent-tickets.ts`, metrik/grafik laporan, notifikasi, & kriptografi)
- **E2E test (Tiers 1–5 & Paket F1–F24):** `npx vitest run --config vitest.e2e.config.ts` setelah `npm run build` (verifikasi klasifikasi `.next`, reachability & proteksi auth, boundary/CSRF, aliran RSC/Partial Prefetching, skenario browser CDP headless, serta suite `paket_tier1`–`paket_tier5_adversarial`; tambahkan `E2E_REQUIRE_LIVE_DB=1` + kredensial `E2E_TEST_EMAIL`/`E2E_TEST_PASSWORD` untuk skenario terautentikasi penuh)
- **Lint & Typecheck:** `npm run lint && npx tsc --noEmit`
- **Build:** `npm run build`
- **Verifikasi RLS Database:** Jalankan [scripts/verify-rls.sql](../scripts/verify-rls.sql) pada SQL Editor Supabase untuk memverifikasi status RLS & policy 15 tabel inti.
- **CI Otomatis:** `.github/workflows/ci.yml` menjalankan test, lint, typecheck, dan build pada setiap push/PR ke `main`.

---

## 6. Riwayat Perubahan

Seluruh catatan perubahan per tanggal, daftar berkas yang ditambah/diubah/dihapus, hasil benchmark performa navigasi, serta migrasi terkait terdokumentasi lengkap di [CHANGELOG.md](../CHANGELOG.md).
