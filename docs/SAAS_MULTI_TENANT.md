> **Bahan masa depan, bukan instruksi kerja.** Sejak koreksi scope 15 Des 2026 proyek ini sistem internal Debito Terban (`docs/saas-paket/00-KOREKSI-SCOPE.md`). Migrasi 0034 dan kode org_id dibekukan: jangan diterapkan ke live atau diperluas sebelum Liandi memutuskan.

# Rencana multi-tenant (Fase 1)

Dokumen kerja untuk Fase 1 roadmap SaaS: fondasi multi-tenant. Setiap langkah dibuat kecil, bisa di-review sendiri, dan diuji dulu di Supabase lokal sebelum menyentuh project live.

## Model data

- `organizations`: satu baris per pelanggan (tenant). Berisi `slug` (untuk subdomain/portal publik), `nama`, `zona_waktu`, dan `prefiks_tiket`.
- `memberships`: relasi user ke organisasi beserta perannya (`user`, `it`, `ga`, `admin`). Satu user bisa menjadi anggota beberapa organisasi dengan peran berbeda. `users.peran` tetap ada selama masa transisi.
- `org_id` ditambahkan ke semua tabel bisnis: sites, categories, tickets, ticket_events, ticket_comments, attachments, remote_credentials, it_status, it_schedule, assets, knowledge_articles, inventory_stocks, stock_movements, settings, in_app_notifications, notification_logs, admin_audit_logs.
- Tabel yang sengaja tetap global: `users` (identitas login), `push_subscriptions` (milik perangkat user), dan tabel bot Telegram (`bot_state`, `telegram_*`). Bot Telegram per tenant dibahas di langkah terpisah.
- Instalasi yang sekarang menjadi organisasi default `debito-jogja` dengan id tetap `00000000-0000-4000-8000-000000000001`.

## Langkah

| # | Isi | Perlu ubah kode app? | Status |
|---|-----|----------------------|--------|
| 1 | `0034_organizations_foundation.sql`: tabel organizations + memberships, `org_id` dengan DEFAULT org default dan backfill, fungsi `user_org_ids()`, trigger sinkron `users.peran` → membership org default | Tidak | Lulus uji lokal (14 Des 2026), belum diterapkan ke live |
| 2 | Helper `getActiveOrg()` di server dan `org_id` eksplisit di setiap insert/query service role; cache key dan tag `use cache` memuat `org_id` | Ya | Sebagian (14 Des 2026): data layer, settings, tiket publik, Cek Mandiri. Sisa: route/aksi yang login & resolusi org dari subdomain |
| 3 | Kunci unik per org: `settings (org_id, kunci)`, `assets (org_id, nomor_aset)`, `inventory_stocks (org_id, kode)`, nomor tiket per org (`prefiks-1042`), sekaligus mengubah `onConflict` di kode | Ya | Belum |
| 4 | RLS berbasis `org_id in (select user_org_ids())` untuk semua tabel di atas; kurangi pemakaian `createAdminClient` di route yang dipicu user | Ya | Belum |
| 5 | Storage path berawalan `org_id/`, channel realtime terfilter per org | Ya | Belum |
| 6 | Test isolasi tenant (dua org, pastikan tidak ada data yang bocor) dijalankan di Supabase lokal dan CI | Test | Belum |
| 7 | Hapus DEFAULT pada `org_id` setelah semua insert mengisi `org_id` eksplisit | Tidak | Belum |

Langkah 1 aman untuk instalasi Debito yang sekarang: aplikasi tidak perlu diubah karena kolom baru punya DEFAULT, dan tidak ada kebijakan RLS lama yang diubah.

## Urutan deploy (penting)

Kode langkah 2 memfilter `org_id`, jadi **migrasi 0034 harus sudah diterapkan di database live sebelum kode ini di-deploy**. Kalau terbalik, semua halaman gagal memuat data (`column settings.org_id does not exist`). Build lokal juga perlu diarahkan ke Supabase lokal:

```powershell
npx supabase status -o env   # ambil API_URL, ANON_KEY, SERVICE_ROLE_KEY
```

lalu set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` ke nilai tersebut sebelum `next build`/`next start`.

## Catatan drift migrasi

Saat `supabase db reset` pertama kali, dua migrasi lama gagal dijalankan dari database kosong karena isinya bergantung pada kondisi database live:

- `0024` mengubah policy `ticket_events` dengan nama lama yang sudah diganti oleh `0019`. Sekarang dibungkus pengecekan keberadaan policy (`0032` sudah menangani kedua nama).
- `0030` memakai UUID kategori dari database live. Sekarang `category_id` menjadi NULL bila kategorinya tidak ada.

Keduanya sudah diterapkan di live, jadi perubahan ini hanya berpengaruh untuk database baru (lokal, staging, tenant baru). Live juga hanya mencatat migrasi 0021 ke atas di `supabase_migrations`. Sebelum memakai `supabase db push` ke live, riwayat migrasinya perlu disamakan dulu dengan `supabase migration repair`.

## Cara menguji langkah 1 di lokal

Butuh Docker Desktop yang sedang berjalan.

```powershell
# config sudah ada di supabase/config.jsonc
npx supabase start       # menyalakan stack lokal
npx supabase db reset    # menjalankan ulang semua migrasi 0001..0034 dari nol
```

Lalu cek:

```sql
select count(*) from public.memberships;                -- sama dengan jumlah users
select count(*) from public.tickets where org_id is null; -- 0
```

## Aturan

- Migrasi baru hanya diterapkan ke project live (`nfpepubznnrmbrutnywl`) setelah lulus `db reset` lokal dan disetujui pemilik.
- Jangan menerima pelanggan kedua sebelum langkah 4 dan 6 lulus.
