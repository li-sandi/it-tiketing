-- ID karyawan pelapor tiket publik (permintaan Miko, 15 Des 2026).
-- Format Debito: DB + 9 angka (tahun join, bulan join, nomor urut), contoh DB250102183.
-- Diisi lewat /api/tiket/publik (service role). Tiket lama dan tiket dari
-- pengguna login boleh kosong.
alter table public.tickets
  add column if not exists pembuat_id_karyawan text
  check (pembuat_id_karyawan is null or pembuat_id_karyawan ~ '^DB[0-9]{2}(0[1-9]|1[0-2])[0-9]{5}$');

-- 0037 memberi SELECT per kolom; kolom baru perlu grant sendiri.
grant select (pembuat_id_karyawan) on public.tickets to authenticated;
