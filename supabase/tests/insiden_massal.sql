-- Uji RPC gangguan massal (0043). Satu transaksi, di-rollback.
begin;

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-0000000000b1', 'ins-user@test.local', 'authenticated', 'authenticated');
insert into public.users (id, nama, email, peran) values
  ('aaaaaaaa-0000-4000-8000-0000000000b1', 'Ins User', 'ins-user@test.local', 'user')
on conflict (id) do update set peran = excluded.peran;

insert into public.tickets (id, pembuat_id, site_id, category_id, tipe, deskripsi, prioritas, penanganan)
select 'eeeeeeee-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-0000000000b1',
       s.id, c.id, c.tipe, 'uji gangguan massal', c.prioritas_default, 'onsite'
from (select id from public.sites limit 1) s,
     (select id, tipe, prioritas_default from public.categories where stock_kode is null and not butuh_aset limit 1) c;

do $$
declare v integer;
begin
  v := public.tambah_terdampak_insiden('eeeeeeee-0000-4000-8000-000000000001');
  v := public.tambah_terdampak_insiden('eeeeeeee-0000-4000-8000-000000000001');
  if v is distinct from (select jumlah_user_terdampak from public.tickets where id = 'eeeeeeee-0000-4000-8000-000000000001') then
    raise exception 'GAGAL: jumlah terdampak tidak sesuai';
  end if;
  raise notice 'lolos: terdampak bertambah (%)', v;

  update public.tickets set status = 'ditutup', ditutup_pada = now() where id = 'eeeeeeee-0000-4000-8000-000000000001';
  if public.tambah_terdampak_insiden('eeeeeeee-0000-4000-8000-000000000001') is not null then
    raise exception 'GAGAL: tiket ditutup tidak boleh bertambah';
  end if;
  raise notice 'lolos: tiket ditutup tidak bertambah';
end;
$$;

set local role authenticated;
do $$
begin
  perform public.tambah_terdampak_insiden('eeeeeeee-0000-4000-8000-000000000001');
  raise exception 'GAGAL: peran login tidak boleh memanggil RPC terdampak';
exception when insufficient_privilege then
  raise notice 'lolos: RPC terdampak hanya untuk server';
end;
$$;
reset role;

set local role anon;
do $$
begin
  perform 1 from public.settings;
  raise exception 'GAGAL: anon tidak boleh membaca settings';
exception when insufficient_privilege then
  raise notice 'lolos: anon tidak bisa membaca settings';
end;
$$;
reset role;

rollback;
