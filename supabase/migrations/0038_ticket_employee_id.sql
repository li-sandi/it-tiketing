-- ID karyawan pelapor tiket publik (permintaan Miko, 15 Des 2026).
-- Diisi lewat /api/tiket/publik (service role). Tiket lama dan tiket dari
-- pengguna login boleh kosong.
alter table public.tickets
  add column if not exists pembuat_id_karyawan text
  check (pembuat_id_karyawan is null or char_length(pembuat_id_karyawan) between 1 and 40);

-- 0037 memberi SELECT per kolom; kolom baru perlu grant sendiri.
grant select (pembuat_id_karyawan) on public.tickets to authenticated;
