# Backup dan pemulihan

## Yang dicadangkan `scripts/backup-db.sh`

| File | Isi | Dipulihkan oleh |
|---|---|---|
| `it_ticketing_<waktu>.sql.gz` (+ `.sha256`) | Semua **data** di skema `public` (tiket, riwayat, komentar, aset, stok, pengaturan, dll.) | `scripts/restore-db.sh` |
| `it_ticketing_<waktu>_auth.sql.gz` (+ `.sha256`) | Data akun login (`auth.users`, `auth.identities`) | Manual, lihat di bawah |

Struktur tabel, policy, dan fungsi **tidak** ada di backup. Semuanya berasal dari `supabase/migrations`, jadi database tujuan harus sudah dimigrasi.

Jalankan:

```bash
DATABASE_URL="postgresql://..." BACKUP_DIR=/path/backup ./scripts/backup-db.sh
```

Skrip ini:
- memeriksa file utuh (`gzip -t` dan penanda akhir pg_dump);
- membuat checksum SHA-256;
- menghapus backup lebih tua dari `RETENTION_DAYS` (default 14).

**Salin semua file ke lokasi lain** (Drive kantor atau NAS). Backup yang hanya ada di server yang sama ikut hilang kalau server rusak.

## Pemulihan

```bash
DATABASE_URL="postgresql://..." ./scripts/restore-db.sh /path/it_ticketing_<waktu>.sql.gz
```

- Checksum diperiksa lebih dulu.
- Semua tabel `public` dikosongkan, lalu diisi data backup, **dalam satu transaksi**. Kalau ada yang gagal, database kembali seperti sebelum restore.
- Trigger dimatikan sementara (`session_replication_role = replica`), supaya nomor tiket, SLA, dan notifikasi tidak dihitung ulang.

Diuji 15 Des 2026 di Supabase lokal. Data tiket dan stok dirusak, lalu dipulihkan, dan hasilnya kembali persis seperti saat backup.

### Akun login

Akun login dikelola Supabase Auth. Kalau project Supabase masih ada, akun biasanya tidak perlu dipulihkan. Kalau pindah ke project baru, muat `*_auth.sql.gz` ke database baru **sebelum** restore data `public`:

```bash
gunzip -c it_ticketing_<waktu>_auth.sql.gz | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction
```

## Yang belum dicadangkan: file lampiran (Supabase Storage)

Foto lampiran di bucket `ticket-attachments` tidak ikut `pg_dump`. Pilihan gratis:
- unduh berkala lewat Supabase CLI: `supabase storage cp -r ss:///ticket-attachments ./backup-lampiran --experimental`;
- atau aktifkan S3 protocol di Supabase, lalu sinkronkan dengan `rclone`.

Foto remote dihapus otomatis setelah tiket selesai, jadi yang perlu disimpan hanya foto masalah.
