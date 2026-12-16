#!/usr/bin/env bash
set -euo pipefail

BACKUP_FILE="${1:?Gunakan: ./scripts/restore-db.sh <path-file.sql.gz>}"
DATABASE_URL="${DATABASE_URL:?DATABASE_URL wajib diset}"

if [[ ! -f "$BACKUP_FILE" ]]; then
  echo "File backup tidak ditemukan: $BACKUP_FILE"
  exit 1
fi

if [[ -f "${BACKUP_FILE}.sha256" ]]; then
  echo "Memeriksa checksum..."
  sha256sum -c "${BACKUP_FILE}.sha256"
else
  echo "PERINGATAN: file checksum ${BACKUP_FILE}.sha256 tidak ada; keutuhan file tidak bisa dipastikan."
fi
gzip -t "$BACKUP_FILE"

echo "PERINGATAN: Pemulihan akan MENGOSONGKAN semua tabel di skema public pada DATABASE_URL"
echo "target, lalu mengisinya dengan data dari backup. Struktur tabel harus sudah sesuai"
echo "migrasi (jalankan migrasi dulu kalau database baru)."
read -r -p "Ketik 'RESTORE' untuk melanjutkan: " CONFIRM
if [[ "$CONFIRM" != "RESTORE" ]]; then
  echo "Dibatalkan."
  exit 1
fi

# Satu transaksi: kalau ada yang gagal, database kembali seperti sebelum restore.
# session_replication_role=replica mematikan trigger/foreign key sementara
# supaya urutan tabel di file tidak jadi masalah dan trigger tidak berjalan ulang.
{
  echo "set session_replication_role = replica;"
  echo "do \$\$ declare r record; begin"
  echo "  for r in select tablename from pg_tables where schemaname = 'public' loop"
  echo "    execute format('truncate table public.%I cascade', r.tablename);"
  echo "  end loop;"
  echo "end \$\$;"
  gunzip -c "$BACKUP_FILE"
  echo "set session_replication_role = origin;"
} | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction --quiet
echo "Pemulihan selesai dari $BACKUP_FILE"
echo "Akun login (file *_auth.sql.gz) tidak dipulihkan otomatis; lihat docs/BACKUP.md."
