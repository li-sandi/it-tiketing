-- Uji reservasi stok (0042) dan keputusan barang oleh IT (0046). Jalankan di database lokal yang sudah dimigrasi:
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
  ('aaaaaaaa-0000-4000-8000-0000000000a2', 'res-ga@test.local', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-4000-8000-0000000000a3', 'res-it@test.local', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-4000-8000-0000000000a4', 'res-it2@test.local', 'authenticated', 'authenticated');
insert into public.users (id, nama, email, peran) values
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'Res User', 'res-user@test.local', 'user'),
  ('aaaaaaaa-0000-4000-8000-0000000000a2', 'Res GA', 'res-ga@test.local', 'ga'),
  ('aaaaaaaa-0000-4000-8000-0000000000a3', 'Res IT', 'res-it@test.local', 'it'),
  ('aaaaaaaa-0000-4000-8000-0000000000a4', 'Res IT 2', 'res-it2@test.local', 'it')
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

create function pg_temp.ambil(p_id uuid) returns void language sql as $$
  update public.tickets set status = 'diproses', it_id = 'aaaaaaaa-0000-4000-8000-0000000000a3', diproses_pada = now() where id = p_id;
$$;

create function pg_temp.putuskan(p_id uuid, p_kode text default 'uji_res', p_nama text default null,
  p_aktor uuid default 'aaaaaaaa-0000-4000-8000-0000000000a3') returns text language sql as $$
  select public.putuskan_barang_tiket(p_id, p_aktor, 'sudah dicek, memang rusak', p_kode, p_nama) ->> 'status';
$$;

-- Memastikan perintah ditolak dengan pesan yang memuat potongan tertentu.
create function pg_temp.ditolak(nama text, perintah text, potongan text) returns void
language plpgsql as $$
begin
  begin
    execute perintah;
  exception when others then
    if position(potongan in sqlerrm) = 0 then
      raise exception 'GAGAL: % (pesan lain: %)', nama, sqlerrm;
    end if;
    raise notice 'lolos: % (%)', nama, sqlerrm;
    return;
  end;
  raise exception 'GAGAL: % seharusnya ditolak', nama;
end;
$$;

create function pg_temp.reservasi(p_id uuid) returns text language sql as $$
  select status from public.stock_reservations where ticket_id = p_id;
$$;
create function pg_temp.tiket(p_id uuid) returns public.tickets language sql as $$
  select * from public.tickets where id = p_id;
$$;

-- Tiket baru selalu ke IT dulu, juga saat stok kosong atau kategori wajib approval.
select pg_temp.cek('tiket 1 masuk antrian IT', pg_temp.tiket_baru('dddddddd-0000-4000-8000-000000000001', now() - interval '3 hours') = 'baru');
select pg_temp.cek('tiket baru belum memesan stok', pg_temp.reservasi('dddddddd-0000-4000-8000-000000000001') is null);
update public.inventory_stocks set jumlah_stok = 0 where kode = 'uji_res';
update public.categories set butuh_approval = true where id = 'cccccccc-0000-4000-8000-0000000000c1';
select pg_temp.cek('tiket 2 tetap masuk antrian IT walau stok kosong',
  pg_temp.tiket_baru('dddddddd-0000-4000-8000-000000000002', now() - interval '2 hours') = 'baru');
select pg_temp.cek('tiket 2 tidak menunggu GA', (pg_temp.tiket('dddddddd-0000-4000-8000-000000000002')).approval_status = 'tidak_perlu');
update public.inventory_stocks set jumlah_stok = 1 where kode = 'uji_res';
update public.categories set butuh_approval = false where id = 'cccccccc-0000-4000-8000-0000000000c1';
select pg_temp.cek('tiket 3 masuk antrian IT', pg_temp.tiket_baru('dddddddd-0000-4000-8000-000000000003', now() - interval '1 hour') = 'baru');

-- Yang boleh memutuskan hanya IT pemegang tiket (atau admin), setelah tiket diambil.
select pg_temp.ditolak('keputusan sebelum tiket diambil', $q$select pg_temp.putuskan('dddddddd-0000-4000-8000-000000000001')$q$, 'Hanya IT yang memegang');
select pg_temp.ambil('dddddddd-0000-4000-8000-000000000001'), pg_temp.ambil('dddddddd-0000-4000-8000-000000000002'), pg_temp.ambil('dddddddd-0000-4000-8000-000000000003');
select pg_temp.cek('tiket yang diambil belum memesan stok', pg_temp.reservasi('dddddddd-0000-4000-8000-000000000001') is null);
select pg_temp.ditolak('stok keluar sebelum keputusan IT',
  $q$select public.adjust_inventory_stock('uji_res', -1, 'keluar', 'dddddddd-0000-4000-8000-000000000001', 'pasang', 'aaaaaaaa-0000-4000-8000-0000000000a3')$q$, 'belum memutuskan');
select pg_temp.ditolak('keputusan oleh IT lain',
  $q$select pg_temp.putuskan('dddddddd-0000-4000-8000-000000000001', 'uji_res', null, 'aaaaaaaa-0000-4000-8000-0000000000a4')$q$, 'Hanya IT yang memegang');
select pg_temp.ditolak('keputusan oleh GA',
  $q$select pg_temp.putuskan('dddddddd-0000-4000-8000-000000000001', 'uji_res', null, 'aaaaaaaa-0000-4000-8000-0000000000a2')$q$, 'Hanya IT atau admin');
select pg_temp.ditolak('barang tidak dikenal', $q$select pg_temp.putuskan('dddddddd-0000-4000-8000-000000000001', 'tidak_ada')$q$, 'tidak ditemukan');

-- Stok 1: tiket pertama dapat barang, tiket kedua menunggu pengadaan.
select pg_temp.cek('tiket 1 dapat stok', pg_temp.putuskan('dddddddd-0000-4000-8000-000000000001') = 'diproses');
select pg_temp.cek('tiket 1 punya reservasi aktif', pg_temp.reservasi('dddddddd-0000-4000-8000-000000000001') = 'aktif');
select pg_temp.cek('tiket 1 tidak butuh GA', (pg_temp.tiket('dddddddd-0000-4000-8000-000000000001')).approval_status = 'tidak_perlu');
select pg_temp.ditolak('keputusan ganda', $q$select pg_temp.putuskan('dddddddd-0000-4000-8000-000000000001')$q$, 'masih punya permintaan');
select pg_temp.cek('tiket 2 menunggu pengadaan (stok sudah dipesan)', pg_temp.putuskan('dddddddd-0000-4000-8000-000000000002') = 'menunggu_pengadaan');
select pg_temp.cek('tiket 2 menunggu GA dan SLA dijeda',
  (pg_temp.tiket('dddddddd-0000-4000-8000-000000000002')).approval_status = 'menunggu' and (pg_temp.tiket('dddddddd-0000-4000-8000-000000000002')).sla_paused_at is not null);
select pg_temp.cek('tiket 3 menunggu pengadaan', pg_temp.putuskan('dddddddd-0000-4000-8000-000000000003') = 'menunggu_pengadaan');

-- Barang yang dipesan tidak boleh keluar untuk keperluan lain atau tiket lain.
select pg_temp.ditolak('stok keluar bebas',
  $q$select public.adjust_inventory_stock('uji_res', -1, 'keluar', null, 'ambil bebas', 'aaaaaaaa-0000-4000-8000-0000000000a3')$q$, 'sudah dipesan');
select pg_temp.ditolak('stok keluar saat menunggu GA',
  $q$select public.adjust_inventory_stock('uji_res', -1, 'keluar', 'dddddddd-0000-4000-8000-000000000002', 'pasang', 'aaaaaaaa-0000-4000-8000-0000000000a3')$q$, 'belum disetujui');
select pg_temp.ditolak('lanjut tanpa stok bebas',
  $q$update public.tickets set status = 'diproses' where id = 'dddddddd-0000-4000-8000-000000000002'$q$, 'belum tersedia');

-- IT menemukan solusi lain: pesanan lepas, tiket tetap di IT, lalu bisa memutuskan lagi.
select public.batal_barang_tiket('dddddddd-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-0000000000a3');
select pg_temp.cek('batal melepas reservasi', pg_temp.reservasi('dddddddd-0000-4000-8000-000000000001') = 'dilepas');
select pg_temp.cek('batal: tiket tetap diproses IT',
  (pg_temp.tiket('dddddddd-0000-4000-8000-000000000001')).status = 'diproses' and (pg_temp.tiket('dddddddd-0000-4000-8000-000000000001')).barang_nama is null);
select pg_temp.ditolak('batal dua kali', $q$select public.batal_barang_tiket('dddddddd-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-0000000000a3')$q$, 'Tidak ada permintaan');
select pg_temp.cek('tiket 1 memutuskan lagi', pg_temp.putuskan('dddddddd-0000-4000-8000-000000000001') = 'diproses');
select pg_temp.cek('reservasi tiket 1 aktif lagi', pg_temp.reservasi('dddddddd-0000-4000-8000-000000000001') = 'aktif');

-- Tiket 1 memakai barangnya: reservasi jadi dipakai, stok 0.
select public.adjust_inventory_stock('uji_res', -1, 'keluar', 'dddddddd-0000-4000-8000-000000000001', 'pasang', 'aaaaaaaa-0000-4000-8000-0000000000a3');
select pg_temp.cek('reservasi tiket 1 dipakai', pg_temp.reservasi('dddddddd-0000-4000-8000-000000000001') = 'dipakai');
select pg_temp.cek('stok jadi 0', (select jumlah_stok from public.inventory_stocks where kode = 'uji_res') = 0);

-- Stok masuk 1: hanya 1 tiket lanjut (yang terlama), langsung ke IT pemegangnya.
select public.adjust_inventory_stock('uji_res', 1, 'masuk', null, 'datang', 'aaaaaaaa-0000-4000-8000-0000000000a2');
select pg_temp.cek('pulihkan hanya 1 tiket (tiket 2, terlama)',
  (select array_agg(id) from public.pulihkan_tiket_pengadaan('uji_res', null)) = array['dddddddd-0000-4000-8000-000000000002'::uuid]);
select pg_temp.cek('tiket 2 kembali ke IT pemegangnya',
  (pg_temp.tiket('dddddddd-0000-4000-8000-000000000002')).status = 'diproses' and (pg_temp.tiket('dddddddd-0000-4000-8000-000000000002')).it_id = 'aaaaaaaa-0000-4000-8000-0000000000a3'
  and (pg_temp.tiket('dddddddd-0000-4000-8000-000000000002')).sla_paused_at is null);
select pg_temp.cek('tiket 2 tidak lagi menunggu persetujuan', (pg_temp.tiket('dddddddd-0000-4000-8000-000000000002')).approval_status = 'tidak_perlu');
select pg_temp.cek('tiket 2 punya reservasi aktif', pg_temp.reservasi('dddddddd-0000-4000-8000-000000000002') = 'aktif');
select pg_temp.cek('tiket 3 tetap menunggu',
  (pg_temp.tiket('dddddddd-0000-4000-8000-000000000003')).status = 'menunggu_pengadaan' and (pg_temp.tiket('dddddddd-0000-4000-8000-000000000003')).approval_status = 'menunggu');

-- Tiket 2 ditutup tanpa memakai barang: reservasi dilepas, tiket 3 bisa dipulihkan.
-- Keputusan GA yang sudah diambil tidak diubah.
update public.tickets set status = 'ditutup', ditutup_pada = now() where id = 'dddddddd-0000-4000-8000-000000000002';
select pg_temp.cek('reservasi tiket 2 dilepas', pg_temp.reservasi('dddddddd-0000-4000-8000-000000000002') = 'dilepas');
update public.tickets set approval_status = 'disetujui' where id = 'dddddddd-0000-4000-8000-000000000003';
select pg_temp.cek('tiket 3 sekarang bisa dipulihkan', (select count(*) from public.pulihkan_tiket_pengadaan('uji_res', null)) = 1);
select pg_temp.cek('persetujuan GA tetap disetujui setelah pulih', (pg_temp.tiket('dddddddd-0000-4000-8000-000000000003')).approval_status = 'disetujui');

-- Barang di luar daftar stok: selalu lewat GA, dan tidak bisa dilewati lewat status.
select pg_temp.tiket_baru('dddddddd-0000-4000-8000-000000000004');
select pg_temp.ambil('dddddddd-0000-4000-8000-000000000004');
select pg_temp.ditolak('barang lain tanpa nama', $q$select pg_temp.putuskan('dddddddd-0000-4000-8000-000000000004', null, ' ')$q$, 'nama barang');
select pg_temp.cek('barang lain menunggu pengadaan', pg_temp.putuskan('dddddddd-0000-4000-8000-000000000004', null, 'USB to jack') = 'menunggu_pengadaan');
select pg_temp.ditolak('lanjut sebelum disetujui GA',
  $q$update public.tickets set status = 'diproses' where id = 'dddddddd-0000-4000-8000-000000000004'$q$, 'menunggu persetujuan');
update public.tickets set approval_status = 'disetujui' where id = 'dddddddd-0000-4000-8000-000000000004';
update public.tickets set status = 'diproses' where id = 'dddddddd-0000-4000-8000-000000000004';
select pg_temp.cek('barang lain lanjut setelah disetujui', (pg_temp.tiket('dddddddd-0000-4000-8000-000000000004')).status = 'diproses');

-- Kategori wajib approval: stok dipesan tapi belum boleh keluar. Ditolak GA = pesanan lepas.
update public.categories set butuh_approval = true where id = 'cccccccc-0000-4000-8000-0000000000c1';
select public.adjust_inventory_stock('uji_res', 1, 'masuk', null, 'datang lagi', 'aaaaaaaa-0000-4000-8000-0000000000a2');
select pg_temp.cek('kategori wajib approval tetap diproses IT', pg_temp.putuskan('dddddddd-0000-4000-8000-000000000004') = 'diproses');
select pg_temp.cek('kategori wajib approval menunggu GA', (pg_temp.tiket('dddddddd-0000-4000-8000-000000000004')).approval_status = 'menunggu');
select pg_temp.ditolak('barang wajib approval keluar sebelum disetujui',
  $q$select public.adjust_inventory_stock('uji_res', -1, 'keluar', 'dddddddd-0000-4000-8000-000000000004', 'pasang', 'aaaaaaaa-0000-4000-8000-0000000000a3')$q$, 'belum disetujui');
update public.tickets set approval_status = 'ditolak', stock_kode = null where id = 'dddddddd-0000-4000-8000-000000000004';
select pg_temp.cek('ditolak GA melepas reservasi', pg_temp.reservasi('dddddddd-0000-4000-8000-000000000004') = 'dilepas');

-- Tiket selesai tidak meninggalkan persetujuan yang menggantung di daftar GA.
select pg_temp.putuskan('dddddddd-0000-4000-8000-000000000004');
update public.tickets set status = 'ditutup', ditutup_pada = now() where id = 'dddddddd-0000-4000-8000-000000000004';
select pg_temp.cek('tiket ditutup tidak lagi menunggu GA', (pg_temp.tiket('dddddddd-0000-4000-8000-000000000004')).approval_status = 'tidak_perlu');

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
do $$
begin
  perform public.putuskan_barang_tiket('dddddddd-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-0000000000a3', 'coba lewat API', 'uji_res');
  raise exception 'GAGAL: peran login seharusnya tidak bisa memanggil putuskan_barang_tiket';
exception when insufficient_privilege then
  raise notice 'lolos: RPC keputusan barang hanya untuk server';
end;
$$;
do $$
begin
  perform public.batal_barang_tiket('dddddddd-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-0000000000a3');
  raise exception 'GAGAL: peran login seharusnya tidak bisa memanggil batal_barang_tiket';
exception when insufficient_privilege then
  raise notice 'lolos: RPC batal barang hanya untuk server';
end;
$$;
do $$
begin
  perform barang_nama, barang_alasan from public.tickets limit 1;
  raise notice 'lolos: kolom barang terbaca peran login';
  update public.tickets set barang_nama = 'x' where false;
  raise exception 'GAGAL: peran login seharusnya tidak bisa menulis kolom barang';
exception when insufficient_privilege then
  raise notice 'lolos: kolom barang tidak bisa ditulis peran login';
end;
$$;
select pg_temp.cek('GA bisa membaca reservasi', (select count(*) from public.stock_reservations) >= 3);
reset role;

rollback;
