#!/usr/bin/env bash
# Backup database aplikasi + checksum.
# - it_ticketing_*.sql.gz      : DATA skema public (semua data aplikasi). Struktur
#                                tabel berasal dari supabase/migrations; restore-db.sh
#                                mengosongkan tabel public lalu memuat data ini.
# - it_ticketing_*_auth.sql.gz : data akun login (auth.users/identities), cadangan
#                                untuk pemulihan manual; skema auth dikelola Supabase.
# File lampiran di Supabase Storage TIDAK ikut; lihat docs/BACKUP.md.
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
DATABASE_URL="${DATABASE_URL:?DATABASE_URL wajib diset}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%d_%H%M%S)"
TARGET_FILE="${BACKUP_DIR}/it_ticketing_${STAMP}.sql.gz"
AUTH_FILE="${BACKUP_DIR}/it_ticketing_${STAMP}_auth.sql.gz"

echo "Membuat backup database ke ${TARGET_FILE}..."
# Data saja: struktur dan policy dikelola migrasi, dan policy Storage bergantung
# pada tabel public sehingga DROP/CREATE ulang tabel tidak bisa dilakukan.
pg_dump "$DATABASE_URL" --no-owner --no-acl --data-only --schema=public | gzip -9 > "$TARGET_FILE"
pg_dump "$DATABASE_URL" --no-owner --no-acl --data-only \
  --table=auth.users --table=auth.identities | gzip -9 > "$AUTH_FILE"

# Pastikan file utuh sebelum dianggap berhasil.
gzip -t "$TARGET_FILE"
if ! gunzip -c "$TARGET_FILE" | tail -n 5 | grep -q "PostgreSQL database dump complete"; then
  echo "Backup tidak lengkap: penanda akhir pg_dump tidak ditemukan." >&2
  exit 1
fi
gzip -t "$AUTH_FILE"
sha256sum "$TARGET_FILE" > "${TARGET_FILE}.sha256"
sha256sum "$AUTH_FILE" > "${AUTH_FILE}.sha256"

echo "Membersihkan backup lebih lama dari ${RETENTION_DAYS} hari..."
find "$BACKUP_DIR" -name "it_ticketing_*.sql.gz*" -type f -mtime "+${RETENTION_DAYS}" -delete

echo "Backup selesai: ${TARGET_FILE}"
echo "Akun login: ${AUTH_FILE}"
echo "Ingat: salin semua file ke lokasi lain (Drive kantor/NAS) supaya tidak hilang bersama server."
