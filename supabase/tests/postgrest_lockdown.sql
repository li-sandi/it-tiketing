-- Uji peran untuk jalur PostgREST langsung (F2-2). Dijalankan di database lokal:
--   docker exec -i supabase_db_it-ticketing psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/postgrest_lockdown.sql
-- Semua data uji dibuat di dalam transaksi dan di-rollback di akhir.
-- Gagal = exception dengan pesan "FAIL: ...".

begin;

create function pg_temp.expect_denied(p_label text, p_sql text)
returns void
language plpgsql
as $$
begin
  execute p_sql;
  raise exception 'FAIL: % tidak ditolak', p_label;
exception
  when insufficient_privilege then
    raise notice 'ok  %', p_label;
end;
$$;

create function pg_temp.expect_rows(p_label text, p_sql text, p_expected bigint)
returns void
language plpgsql
as $$
declare
  v_count bigint;
begin
  execute format('select count(*) from (%s) q', p_sql) into v_count;
  if v_count <> p_expected then
    raise exception 'FAIL: % memberi % baris, harusnya %', p_label, v_count, p_expected;
  end if;
  raise notice 'ok  %', p_label;
end;
$$;

create function pg_temp.login(p_user uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

grant execute on all functions in schema pg_temp to anon, authenticated;

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'user@test.local', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'ga@test.local', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'it@test.local', 'authenticated', 'authenticated');
insert into public.users (id, nama, email, peran) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Uji User', 'user@test.local', 'user'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'Uji GA', 'ga@test.local', 'ga'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'Uji IT', 'it@test.local', 'it')
on conflict (id) do update set peran = excluded.peran;

insert into public.tickets (id, pembuat_id, site_id, category_id, tipe, deskripsi, prioritas, penanganan)
select 'bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
       s.id, c.id, c.tipe, 'tiket uji lockdown', c.prioritas_default, 'remote'
from (select id from public.sites limit 1) s, (select id, tipe, prioritas_default from public.categories limit 1) c;

-- anon
set local role anon;
select pg_temp.expect_denied('anon insert tickets', $q$insert into public.tickets (deskripsi) values ('x')$q$);
select pg_temp.expect_denied('anon insert sites', $q$insert into public.sites (nama) values ('x')$q$);
select pg_temp.expect_denied('anon update users', $q$update public.users set nama = 'x'$q$);
select pg_temp.expect_denied('anon delete categories', $q$delete from public.categories$q$);
select pg_temp.expect_denied('anon truncate ticket_events', $q$truncate public.ticket_events$q$);
select pg_temp.expect_denied('anon baca akses_token', $q$select akses_token from public.tickets$q$);
select pg_temp.expect_rows('anon baca sites', 'select 1 from public.sites', 0);
select pg_temp.expect_rows('anon baca it_schedule', 'select 1 from public.it_schedule', 0);
reset role;

-- user, GA, IT
do $$
declare
  v_user uuid;
begin
  foreach v_user in array array[
    'aaaaaaaa-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000002',
    'aaaaaaaa-0000-4000-8000-000000000003'
  ]::uuid[]
  loop
    perform pg_temp.login(v_user);
    perform pg_temp.expect_denied(v_user || ' baca akses_token', $q$select akses_token from public.tickets$q$);
    perform pg_temp.expect_denied(v_user || ' delete tickets', $q$delete from public.tickets$q$);
    perform pg_temp.expect_denied(v_user || ' delete ticket_events', $q$delete from public.ticket_events$q$);
    perform pg_temp.expect_denied(v_user || ' delete attachments', $q$delete from public.attachments$q$);
    perform pg_temp.expect_denied(v_user || ' truncate tickets', $q$truncate public.tickets$q$);
    perform pg_temp.expect_denied(v_user || ' ubah peran', $q$update public.users set peran = 'admin' where id = auth.uid()$q$);
    perform pg_temp.expect_denied(v_user || ' insert tiket langsung', format($q$insert into public.tickets (pembuat_id, site_id, category_id, tipe, deskripsi, prioritas, penanganan) select %L, site_id, category_id, tipe, 'spam', 'P0', 'onsite' from public.tickets where id = 'bbbbbbbb-0000-4000-8000-000000000001'$q$, v_user));
    perform pg_temp.expect_denied(v_user || ' update kredensial remote', $q$update public.remote_credentials set password_terenkripsi = 'teks-biasa', kedaluwarsa_pada = now() + interval '10 years'$q$);
    perform pg_temp.expect_denied(v_user || ' insert kredensial remote', $q$insert into public.remote_credentials (ticket_id, aplikasi, remote_id) values ('bbbbbbbb-0000-4000-8000-000000000001', 'anydesk', '123')$q$);
    perform pg_temp.expect_denied(v_user || ' baca cron_heartbeats', $q$select 1 from public.cron_heartbeats$q$);
    perform set_config('role', 'postgres', true);
  end loop;
end;
$$;

-- Jalur yang masih harus jalan.
select pg_temp.login('aaaaaaaa-0000-4000-8000-000000000001');
select pg_temp.expect_rows('user baca tiket sendiri', $q$select id, nomor_tiket, status from public.tickets where id = 'bbbbbbbb-0000-4000-8000-000000000001'$q$, 1);
-- Harus tidak error (berhenti langganan push lewat client user).
delete from public.push_subscriptions where user_id = auth.uid();
reset role;

select pg_temp.login('aaaaaaaa-0000-4000-8000-000000000003');
select pg_temp.expect_rows('IT baca semua tiket', $q$select id from public.tickets where id = 'bbbbbbbb-0000-4000-8000-000000000001'$q$, 1);
reset role;

rollback;
