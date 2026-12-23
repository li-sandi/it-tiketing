-- 0042: reservasi stok sparepart (audit 8 Des 2026, "stok tidak direservasi").
--
-- Masalah: tiket baru hanya melihat jumlah_stok > 0. Kalau stok tinggal 1 dan
-- dua tiket masuk, keduanya dianggap "ada barang" dan dua-duanya dijanjikan.
--
-- Perbaikan:
-- 1. Tabel stock_reservations: satu tiket memesan 1 unit sparepart kategorinya.
--    Status aktif -> dipakai (stok keluar untuk tiket itu) atau dilepas
--    (tiket selesai/ditutup tanpa memakai barang).
-- 2. Stok bebas = jumlah_stok - reservasi aktif. Tiket baru, klaim tiket
--    menunggu pengadaan, dan pemulihan antrian memakai stok bebas, dengan
--    baris stok dikunci (FOR UPDATE) supaya dua permintaan tidak berebut.
-- 3. Stok keluar tanpa reservasi tidak boleh memakan barang yang sudah dipesan
--    tiket lain. Penyesuaian (opname) tetap boleh, karena mencatat kenyataan.
-- Semua penulisan reservasi lewat fungsi/trigger security definer; peran login
-- hanya bisa membaca (GA/IT/admin).

create table if not exists public.stock_reservations (
  id uuid primary key default gen_random_uuid(),
  stock_id uuid not null references public.inventory_stocks(id) on delete cascade,
  ticket_id uuid not null unique references public.tickets(id) on delete cascade,
  status text not null default 'aktif' check (status in ('aktif', 'dipakai', 'dilepas')),
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create index if not exists idx_stock_reservations_aktif
  on public.stock_reservations (stock_id)
  where status = 'aktif';

alter table public.stock_reservations enable row level security;
revoke all on table public.stock_reservations from anon, authenticated;
grant select on table public.stock_reservations to authenticated;

drop policy if exists "Staf membaca reservasi stok" on public.stock_reservations;
create policy "Staf membaca reservasi stok"
  on public.stock_reservations for select
  to authenticated
  using ((select public.current_app_role()) = any (array['ga', 'it', 'admin']));

-- Jumlah unit yang sedang dipesan tiket (status aktif).
create or replace function public.stok_dipesan(p_stock_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.stock_reservations
  where stock_id = p_stock_id
    and status = 'aktif';
$$;

revoke all on function public.stok_dipesan(uuid) from public, anon, authenticated;
grant execute on function public.stok_dipesan(uuid) to service_role;

-- 1. Tiket baru: cek stok bebas, bukan stok total.
create or replace function public.init_ticket_asset_and_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  matched_asset_id uuid;
  cat_needs_approval boolean := false;
  cat_stock_kode text := null;
  v_stock_id uuid;
  v_jumlah integer := 0;
  available_stock integer := 0;
begin
  if new.nomor_aset is not null and pg_catalog.btrim(new.nomor_aset) <> '' then
    select id into matched_asset_id
    from public.assets
    where lower(nomor_aset) = lower(pg_catalog.btrim(new.nomor_aset))
    limit 1;
    if matched_asset_id is not null then
      new.asset_id := matched_asset_id;
    end if;
  end if;

  select
    coalesce(butuh_approval, false),
    stock_kode
  into cat_needs_approval, cat_stock_kode
  from public.categories
  where id = new.category_id;

  new.stock_kode := cat_stock_kode;

  if cat_stock_kode is not null then
    -- Kunci baris stok sampai transaksi selesai: tiket lain yang masuk
    -- bersamaan menunggu, lalu melihat reservasi tiket ini.
    select id, coalesce(jumlah_stok, 0)
    into v_stock_id, v_jumlah
    from public.inventory_stocks
    where kode = cat_stock_kode
    for update;

    available_stock := coalesce(v_jumlah, 0) - coalesce(public.stok_dipesan(v_stock_id), 0);

    if available_stock <= 0 then
      new.status := 'menunggu_pengadaan';
      new.sla_paused_at := pg_catalog.now();
      new.approval_status := 'menunggu';
      new.estimasi_pengadaan := (
        pg_catalog.date_trunc('month', pg_catalog.now() at time zone 'Asia/Jakarta')
        + interval '1 month'
      )::date;
      return new;
    end if;
  end if;

  if cat_needs_approval or coalesce(new.rekomendasi_upgrade_ram, false) then
    new.approval_status := 'menunggu';
  else
    new.approval_status := 'tidak_perlu';
  end if;

  return new;
end;
$function$;

-- 2. Buat reservasi untuk tiket yang mendapat barang.
create or replace function public.buat_reservasi_stok_tiket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.stock_kode is null
     or new.status in ('menunggu_pengadaan', 'selesai', 'ditutup') then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status is not distinct from 'menunggu_pengadaan' then
    null; -- keluar dari menunggu pengadaan: pesan barang sekarang
  elsif tg_op = 'UPDATE' then
    return new;
  end if;

  insert into public.stock_reservations (stock_id, ticket_id)
  select s.id, new.id
  from public.inventory_stocks s
  where s.kode = new.stock_kode
  on conflict (ticket_id) do update
    set status = 'aktif',
        stock_id = excluded.stock_id,
        diperbarui_pada = pg_catalog.now()
    where public.stock_reservations.status = 'dilepas';

  return new;
end;
$$;

revoke all on function public.buat_reservasi_stok_tiket() from public, anon, authenticated;

drop trigger if exists trg_buat_reservasi_stok_tiket on public.tickets;
create trigger trg_buat_reservasi_stok_tiket
  after insert or update of status on public.tickets
  for each row execute function public.buat_reservasi_stok_tiket();

-- 3. Keluar dari menunggu pengadaan hanya kalau ada stok bebas.
create or replace function public.cek_stok_keluar_pengadaan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stock public.inventory_stocks%rowtype;
  v_bebas integer;
begin
  if old.status = 'menunggu_pengadaan'
     and new.status not in ('menunggu_pengadaan', 'selesai', 'ditutup')
     and new.stock_kode is not null then
    select * into v_stock
    from public.inventory_stocks
    where kode = new.stock_kode
    for update;

    if found then
      v_bebas := v_stock.jumlah_stok - public.stok_dipesan(v_stock.id);
      if v_bebas <= 0 then
        raise exception 'Stok % belum tersedia untuk tiket ini (stok %, sudah dipesan tiket lain %).',
          v_stock.nama, v_stock.jumlah_stok, public.stok_dipesan(v_stock.id)
          using errcode = 'P0001';
      end if;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.cek_stok_keluar_pengadaan() from public, anon, authenticated;

drop trigger if exists trg_cek_stok_keluar_pengadaan on public.tickets;
create trigger trg_cek_stok_keluar_pengadaan
  before update of status on public.tickets
  for each row execute function public.cek_stok_keluar_pengadaan();

-- 4. Tiket selesai/ditutup tanpa memakai barang: lepas reservasinya.
create or replace function public.lepas_reservasi_stok_tiket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('selesai', 'ditutup')
     and old.status is distinct from new.status then
    update public.stock_reservations
    set status = 'dilepas',
        diperbarui_pada = pg_catalog.now()
    where ticket_id = new.id
      and status = 'aktif';
  end if;
  return new;
end;
$$;

revoke all on function public.lepas_reservasi_stok_tiket() from public, anon, authenticated;

drop trigger if exists trg_lepas_reservasi_stok_tiket on public.tickets;
create trigger trg_lepas_reservasi_stok_tiket
  after update of status on public.tickets
  for each row execute function public.lepas_reservasi_stok_tiket();

-- 5. Mutasi stok sadar reservasi.
create or replace function public.adjust_inventory_stock(
  p_kode text,
  p_delta integer,
  p_jenis text,
  p_ticket_id uuid default null,
  p_catatan text default null,
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_jwt_role text := auth.role();
  v_role text := public.current_app_role();
  v_actor uuid := coalesce(p_actor_id, v_uid);
  v_stock public.inventory_stocks%rowtype;
  v_next integer;
  v_movement_id uuid;
  v_dipesan integer;
  v_punya_reservasi boolean := false;
begin
  if v_jwt_role <> 'service_role' and (v_uid is null or v_role not in ('ga', 'it', 'admin')) then
    raise exception 'Akses ditolak: hanya GA, IT, atau Admin yang dapat mengubah stok.'
      using errcode = '42501';
  end if;

  if p_jenis not in ('masuk', 'keluar', 'penyesuaian') then
    raise exception 'Jenis mutasi stok tidak valid: %', p_jenis;
  end if;

  if p_delta = 0 then
    raise exception 'Perubahan stok tidak boleh 0.';
  end if;

  select * into v_stock
  from public.inventory_stocks
  where kode = p_kode
  for update;

  if not found then
    raise exception 'Sparepart dengan kode % tidak ditemukan.', p_kode;
  end if;

  v_next := v_stock.jumlah_stok + p_delta;
  if v_next < 0 then
    raise exception 'Stok % tidak mencukupi (tersedia: %, dibutuhkan: %).',
      v_stock.nama, v_stock.jumlah_stok, abs(p_delta)
      using errcode = 'P0001';
  end if;

  if p_jenis = 'keluar' and p_delta < 0 then
    if p_ticket_id is not null then
      select exists (
        select 1 from public.stock_reservations
        where ticket_id = p_ticket_id
          and stock_id = v_stock.id
          and status = 'aktif'
      ) into v_punya_reservasi;
    end if;

    -- Barang yang dipesan tiket lain tidak boleh ikut keluar.
    v_dipesan := public.stok_dipesan(v_stock.id) - case when v_punya_reservasi then 1 else 0 end;
    if v_next < v_dipesan then
      raise exception 'Stok % sudah dipesan untuk tiket lain (stok %, dipesan %).',
        v_stock.nama, v_stock.jumlah_stok, public.stok_dipesan(v_stock.id)
        using errcode = 'P0001';
    end if;
  end if;

  update public.inventory_stocks
  set
    jumlah_stok = v_next,
    updated_by = v_actor,
    updated_at = pg_catalog.now()
  where id = v_stock.id;

  insert into public.stock_movements (
    stock_id, ticket_id, jenis, perubahan, stok_sebelum, stok_sesudah, catatan, aktor_id
  )
  values (
    v_stock.id, p_ticket_id, p_jenis, p_delta, v_stock.jumlah_stok, v_next, p_catatan, v_actor
  )
  returning id into v_movement_id;

  if v_punya_reservasi then
    update public.stock_reservations
    set status = 'dipakai',
        diperbarui_pada = pg_catalog.now()
    where ticket_id = p_ticket_id
      and status = 'aktif';
  end if;

  return jsonb_build_object(
    'movement_id', v_movement_id,
    'kode', v_stock.kode,
    'nama', v_stock.nama,
    'satuan', v_stock.satuan,
    'stok_sebelum', v_stock.jumlah_stok,
    'stok_sesudah', v_next,
    'stok_minimum', v_stock.stok_minimum,
    'stok_dipesan', public.stok_dipesan(v_stock.id)
  );
end;
$function$;

revoke all on function public.adjust_inventory_stock(text, integer, text, uuid, text, uuid)
  from public, anon;
grant execute on function public.adjust_inventory_stock(text, integer, text, uuid, text, uuid)
  to authenticated, service_role;

-- 6. Pulihkan tiket menunggu pengadaan sebanyak stok bebas, yang terlama dulu.
create or replace function public.pulihkan_tiket_pengadaan(
  p_kode text,
  p_ticket_ids uuid[] default null
)
returns table (id uuid, nomor_tiket text, it_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stock public.inventory_stocks%rowtype;
  v_bebas integer;
  r record;
begin
  select * into v_stock
  from public.inventory_stocks s
  where s.kode = p_kode
  for update;

  if not found then
    raise exception 'Sparepart dengan kode % tidak ditemukan.', p_kode
      using errcode = 'P0001';
  end if;

  v_bebas := v_stock.jumlah_stok - public.stok_dipesan(v_stock.id);

  for r in
    select t.id
    from public.tickets t
    where t.status = 'menunggu_pengadaan'
      and t.stock_kode = p_kode
      and (p_ticket_ids is null or t.id = any (p_ticket_ids))
    order by t.dibuat_pada, t.id
    for update of t
  loop
    exit when v_bebas <= 0;

    update public.tickets t
    set status = 'baru',
        estimasi_pengadaan = null
    where t.id = r.id
    returning t.id, t.nomor_tiket, t.it_id into id, nomor_tiket, it_id;

    v_bebas := v_bebas - 1;
    return next;
  end loop;
end;
$$;

revoke all on function public.pulihkan_tiket_pengadaan(text, uuid[]) from public, anon, authenticated;
grant execute on function public.pulihkan_tiket_pengadaan(text, uuid[]) to service_role;

-- 7. Tiket terbuka yang sudah memegang barang tapi belum memakainya: pesan sekarang.
insert into public.stock_reservations (stock_id, ticket_id)
select s.id, t.id
from public.tickets t
join public.inventory_stocks s on s.kode = t.stock_kode
where t.status not in ('menunggu_pengadaan', 'selesai', 'ditutup')
  and not exists (
    select 1 from public.stock_movements m
    where m.ticket_id = t.id and m.jenis = 'keluar'
  )
on conflict (ticket_id) do nothing;
