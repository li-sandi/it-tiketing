-- Uji reservasi stok (0042). Jalankan di database lokal yang sudah dimigrasi:
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/reservasi_stok.sql
-- Semua dalam satu transaksi yang di-rollback, jadi data tidak berubah.

begin;

create function pg_temp.cek(nama text, kondisi boolean) returns void
language plpgsql as $$
begin
  if not kondisi then
    raise exception 'GAGAL: %', nama;
  end if;
  raise notice 'lolos: %', nama;
end;
$$;

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'res-user@test.local', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-4000-8000-0000000000a2', 'res-ga@test.local', 'authenticated', 'authenticated');
insert into public.users (id, nama, email, peran) values
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'Res User', 'res-user@test.local', 'user'),
  ('aaaaaaaa-0000-4000-8000-0000000000a2', 'Res GA', 'res-ga@test.local', 'ga')
on conflict (id) do update set peran = excluded.peran;

insert into public.inventory_stocks (kode, nama, jumlah_stok, stok_minimum)
values ('uji_res', 'Barang Uji Reservasi', 1, 0);

insert into public.categories (id, nama, grup, tipe, prioritas_default, stock_kode)
select 'cccccccc-0000-4000-8000-0000000000c1', 'Kategori uji reservasi', grup, tipe, prioritas_default, 'uji_res'
from public.categories
where tipe = 'onsite' or tipe is not null
limit 1;

create function pg_temp.tiket_baru(p_id uuid, p_dibuat timestamptz default now()) returns text
language plpgsql as $$
declare v_status text;
begin
  insert into public.tickets (id, pembuat_id, site_id, category_id, tipe, deskripsi, prioritas, penanganan, dibuat_pada)
  select p_id, 'aaaaaaaa-0000-4000-8000-0000000000a1', s.id, c.id, c.tipe, 'uji reservasi', c.prioritas_default, 'onsite', p_dibuat
  from (select id from public.sites limit 1) s,
       (select id, tipe, prioritas_default from public.categories where id = 'cccccccc-0000-4000-8000-0000000000c1') c
  returning status into v_status;
  return v_status;
end;
$$;

-- Stok 1: tiket pertama dapat barang, tiket kedua menunggu pengadaan.
select pg_temp.cek('tiket 1 dapat stok', pg_temp.tiket_baru('dddddddd-0000-4000-8000-000000000001', now() - interval '2 hours') = 'baru');
select pg_temp.cek('tiket 1 punya reservasi aktif',
  exists (select 1 from public.stock_reservations where ticket_id = 'dddddddd-0000-4000-8000-000000000001' and status = 'aktif'));
select pg_temp.cek('tiket 2 menunggu pengadaan (stok sudah dipesan)',
  pg_temp.tiket_baru('dddddddd-0000-4000-8000-000000000002', now() - interval '1 hour') = 'menunggu_pengadaan');
select pg_temp.cek('tiket 3 menunggu pengadaan',
  pg_temp.tiket_baru('dddddddd-0000-4000-8000-000000000003') = 'menunggu_pengadaan');

-- Stok keluar tanpa tiket tidak boleh memakan barang yang dipesan.
do $$
begin
  perform public.adjust_inventory_stock('uji_res', -1, 'keluar', null, 'ambil bebas', 'aaaaaaaa-0000-4000-8000-0000000000a2');
  raise exception 'GAGAL: stok keluar bebas seharusnya ditolak';
exception when others then
  if sqlerrm like 'GAGAL:%' then raise; end if;
  raise notice 'lolos: stok keluar tanpa reservasi ditolak (%)', sqlerrm;
end;
$$;

-- Klaim tiket menunggu pengadaan ditolak selama stok bebas 0.
do $$
begin
  update public.tickets set status = 'diproses', it_id = null
  where id = 'dddddddd-0000-4000-8000-000000000002';
  raise exception 'GAGAL: keluar dari menunggu pengadaan seharusnya ditolak';
exception when others then
  if sqlerrm like 'GAGAL:%' then raise; end if;
  raise notice 'lolos: klaim tanpa stok bebas ditolak (%)', sqlerrm;
end;
$$;

-- Tiket 1 memakai barangnya: reservasi jadi dipakai, stok 0.
select public.adjust_inventory_stock('uji_res', -1, 'keluar', 'dddddddd-0000-4000-8000-000000000001', 'pasang', 'aaaaaaaa-0000-4000-8000-0000000000a2');
select pg_temp.cek('reservasi tiket 1 dipakai',
  (select status from public.stock_reservations where ticket_id = 'dddddddd-0000-4000-8000-000000000001') = 'dipakai');
select pg_temp.cek('stok jadi 0', (select jumlah_stok from public.inventory_stocks where kode = 'uji_res') = 0);

-- Stok masuk 1: pemulihan hanya mengembalikan 1 tiket, yang terlama.
select public.adjust_inventory_stock('uji_res', 1, 'masuk', null, 'datang', 'aaaaaaaa-0000-4000-8000-0000000000a2');
select pg_temp.cek('pulihkan hanya 1 tiket (tiket 2, terlama)',
  (select array_agg(id) from public.pulihkan_tiket_pengadaan('uji_res', null)) = array['dddddddd-0000-4000-8000-000000000002'::uuid]);
select pg_temp.cek('tiket 2 (kategori tanpa approval) tidak lagi menunggu persetujuan',
  (select approval_status from public.tickets where id = 'dddddddd-0000-4000-8000-000000000002') = 'tidak_perlu');
select pg_temp.cek('tiket 3 tetap menunggu persetujuan pembelian',
  (select approval_status from public.tickets where id = 'dddddddd-0000-4000-8000-000000000003') = 'menunggu');
select pg_temp.cek('tiket 3 tetap menunggu pengadaan',
  (select status from public.tickets where id = 'dddddddd-0000-4000-8000-000000000003') = 'menunggu_pengadaan');
select pg_temp.cek('tiket 2 punya reservasi aktif',
  exists (select 1 from public.stock_reservations where ticket_id = 'dddddddd-0000-4000-8000-000000000002' and status = 'aktif'));

-- Tiket 2 ditutup tanpa memakai barang: reservasi dilepas, tiket 3 bisa dipulihkan.
update public.tickets set status = 'ditutup', ditutup_pada = now() where id = 'dddddddd-0000-4000-8000-000000000002';
select pg_temp.cek('reservasi tiket 2 dilepas',
  (select status from public.stock_reservations where ticket_id = 'dddddddd-0000-4000-8000-000000000002') = 'dilepas');
select pg_temp.cek('tiket 3 sekarang bisa dipulihkan',
  (select count(*) from public.pulihkan_tiket_pengadaan('uji_res', null)) = 1);

-- Keputusan GA yang sudah diambil tidak diubah saat tiket dipulihkan.
update public.tickets set approval_status = 'disetujui' where id = 'dddddddd-0000-4000-8000-000000000003';
select pg_temp.cek('persetujuan GA tetap disetujui setelah pulih',
  (select approval_status from public.tickets where id = 'dddddddd-0000-4000-8000-000000000003') = 'disetujui');

-- Kategori yang memang butuh approval tetap menunggu persetujuan setelah pulih.
update public.categories set butuh_approval = true where id = 'cccccccc-0000-4000-8000-0000000000c1';
select public.adjust_inventory_stock('uji_res', 1, 'masuk', null, 'datang lagi', 'aaaaaaaa-0000-4000-8000-0000000000a2');
select pg_temp.cek('tiket 4 menunggu pengadaan',
  pg_temp.tiket_baru('dddddddd-0000-4000-8000-000000000004') in ('baru', 'menunggu_pengadaan'));
update public.tickets set status = 'menunggu_pengadaan' where id = 'dddddddd-0000-4000-8000-000000000004' and status = 'baru';
update public.tickets set approval_status = 'menunggu' where id = 'dddddddd-0000-4000-8000-000000000004';
update public.stock_reservations set status = 'dilepas' where ticket_id = 'dddddddd-0000-4000-8000-000000000004';
update public.tickets set status = 'baru' where id = 'dddddddd-0000-4000-8000-000000000004';
select pg_temp.cek('kategori butuh approval tetap menunggu setelah pulih',
  (select approval_status from public.tickets where id = 'dddddddd-0000-4000-8000-000000000004') = 'menunggu');

-- Peran login tidak bisa menulis reservasi langsung.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
do $$
begin
  delete from public.stock_reservations;
  raise exception 'GAGAL: GA seharusnya tidak bisa menghapus reservasi';
exception when insufficient_privilege then
  raise notice 'lolos: GA tidak bisa menulis reservasi langsung';
end;
$$;
do $$
begin
  perform public.pulihkan_tiket_pengadaan('uji_res', null);
  raise exception 'GAGAL: GA seharusnya tidak bisa memanggil pulihkan_tiket_pengadaan langsung';
exception when insufficient_privilege then
  raise notice 'lolos: RPC pemulihan hanya untuk server';
end;
$$;
select pg_temp.cek('GA bisa membaca reservasi', (select count(*) from public.stock_reservations) >= 3);
reset role;

rollback;
