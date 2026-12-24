-- 0045: semua tiket ke IT dulu, IT yang memutuskan butuh barang atau tidak.
--
-- Permintaan MIko (23 Des 2026): laporan headset sering cukup diberi USB to
-- jack, jadi penggantian aset, headset, tambah RAM, dan sejenisnya harus
-- diputuskan IT setelah memeriksa, bukan otomatis dari kategori laporan.
--
-- Sebelumnya tiket baru langsung memesan stok kategorinya, atau melompat ke
-- "menunggu pengadaan" + persetujuan GA kalau stok kosong. Sekarang:
-- 1. Tiket baru selalu berstatus baru, tanpa pesanan stok dan tanpa approval.
-- 2. Setelah mengambil tiket, IT memanggil putuskan_barang_tiket. Baru di situ
--    stok dipesan, atau pengadaan + persetujuan GA dimulai.
-- 3. IT bisa membatalkan lewat batal_barang_tiket kalau ada solusi lain.
-- 4. Tiket yang kembali dari pengadaan langsung ke IT pemegangnya.
-- categories.stock_kode sekarang hanya saran barang untuk IT.

alter table public.tickets
  add column if not exists barang_nama text,
  add column if not exists barang_alasan text,
  add column if not exists barang_diputuskan_oleh uuid references public.users(id) on delete set null,
  add column if not exists barang_diputuskan_pada timestamptz;

-- Peran login membaca tiket per kolom (0037), jadi kolom baru perlu izin baca.
-- Tidak ada izin tulis: perubahan hanya lewat fungsi server di bawah.
grant select (barang_nama, barang_alasan, barang_diputuskan_pada)
  on public.tickets to authenticated;

alter table public.ticket_events drop constraint if exists ticket_events_jenis_check;
alter table public.ticket_events add constraint ticket_events_jenis_check
  check (jenis in ('status', 'assign', 'komentar', 'kredensial_dilihat', 'aging', 'merge', 'approval', 'barang'));

-- 1. Tiket baru: hanya mencocokkan aset. Stok dan approval menunggu keputusan IT.
create or replace function public.init_ticket_asset_and_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  matched_asset_id uuid;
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

  new.stock_kode := null;
  new.approval_status := 'tidak_perlu';
  return new;
end;
$function$;

-- 2. Penjaga perubahan status.
create or replace function public.cek_stok_keluar_pengadaan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stock public.inventory_stocks%rowtype;
  v_butuh_approval boolean := false;
begin
  -- Tiket selesai/ditutup: persetujuan yang masih menunggu tidak diperlukan lagi.
  if new.status in ('selesai', 'ditutup') then
    if new.approval_status = 'menunggu' then
      new.approval_status := 'tidak_perlu';
    end if;
    return new;
  end if;

  if old.status = 'menunggu_pengadaan' and new.status <> 'menunggu_pengadaan' then
    if new.stock_kode is not null then
      select * into v_stock
      from public.inventory_stocks
      where kode = new.stock_kode
      for update;

      if found and v_stock.jumlah_stok - public.stok_dipesan(v_stock.id) <= 0 then
        raise exception 'Stok % belum tersedia untuk tiket ini (stok %, sudah dipesan tiket lain %).',
          v_stock.nama, v_stock.jumlah_stok, public.stok_dipesan(v_stock.id)
          using errcode = 'P0001';
      end if;

      -- Barang sudah ada: persetujuan pembelian gugur, kecuali kategorinya
      -- memang wajib disetujui GA.
      if new.approval_status = 'menunggu' then
        select coalesce(c.butuh_approval, false)
        into v_butuh_approval
        from public.categories c
        where c.id = new.category_id;

        if not coalesce(v_butuh_approval, false) then
          new.approval_status := 'tidak_perlu';
        end if;
      end if;
    elsif new.approval_status = 'menunggu' then
      raise exception 'Permintaan barang masih menunggu persetujuan GA/Admin. Batalkan permintaan barang kalau sudah ada solusi lain.'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.cek_stok_keluar_pengadaan() from public, anon, authenticated;

-- 3. Pesanan stok dilepas saat tiket selesai/ditutup, atau saat barangnya
--    dibatalkan IT / ditolak GA (stock_kode dikosongkan).
create or replace function public.lepas_reservasi_stok_tiket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.status in ('selesai', 'ditutup') and old.status is distinct from new.status)
     or (new.stock_kode is null and old.stock_kode is not null) then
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
  after update of status, stock_kode on public.tickets
  for each row execute function public.lepas_reservasi_stok_tiket();

-- 4. IT memutuskan tiket butuh barang. p_stock_kode null = barang di luar
--    daftar stok (misalnya ganti laptop), namanya di p_barang_nama.
create or replace function public.putuskan_barang_tiket(
  p_ticket_id uuid,
  p_aktor_id uuid,
  p_alasan text,
  p_stock_kode text default null,
  p_barang_nama text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.tickets%rowtype;
  v_stock public.inventory_stocks%rowtype;
  v_peran text;
  v_nama text;
  v_alasan text := pg_catalog.btrim(coalesce(p_alasan, ''));
  v_ada_stok boolean := false;
  v_butuh_approval boolean := false;
  v_status text;
  v_approval text;
begin
  if pg_catalog.length(v_alasan) not between 5 and 1000 then
    raise exception 'Tulis hasil pengecekan, 5 sampai 1.000 karakter.' using errcode = 'P0001';
  end if;

  select peran into v_peran from public.users where id = p_aktor_id;
  if v_peran is null or v_peran not in ('it', 'admin') then
    raise exception 'Hanya IT atau admin yang memutuskan kebutuhan barang.' using errcode = 'P0001';
  end if;

  -- Stok dikunci lebih dulu, urutannya sama dengan pulihkan_tiket_pengadaan.
  if p_stock_kode is not null then
    select * into v_stock from public.inventory_stocks where kode = p_stock_kode for update;
    if not found then
      raise exception 'Barang tidak ditemukan di daftar stok.' using errcode = 'P0001';
    end if;
    v_nama := v_stock.nama;
  else
    v_nama := pg_catalog.btrim(coalesce(p_barang_nama, ''));
    if pg_catalog.length(v_nama) not between 3 and 120 then
      raise exception 'Tulis nama barang, 3 sampai 120 karakter.' using errcode = 'P0001';
    end if;
  end if;

  select * into v_ticket from public.tickets where id = p_ticket_id for update;
  if not found then
    raise exception 'Tiket tidak ditemukan.' using errcode = 'P0001';
  end if;
  if v_peran <> 'admin' and v_ticket.it_id is distinct from p_aktor_id then
    raise exception 'Hanya IT yang memegang tiket ini yang memutuskan kebutuhan barang.' using errcode = 'P0001';
  end if;
  if v_ticket.it_id is null or v_ticket.status <> 'diproses' then
    raise exception 'Kebutuhan barang diputuskan saat tiket sedang diproses IT.' using errcode = 'P0001';
  end if;
  if v_ticket.approval_status = 'menunggu'
     or exists (
       select 1 from public.stock_reservations
       where ticket_id = p_ticket_id and status = 'aktif'
     ) then
    raise exception 'Tiket ini masih punya permintaan barang. Batalkan dulu kalau ingin mengganti.' using errcode = 'P0001';
  end if;

  select coalesce(butuh_approval, false) into v_butuh_approval
  from public.categories where id = v_ticket.category_id;

  if p_stock_kode is not null then
    v_ada_stok := v_stock.jumlah_stok - public.stok_dipesan(v_stock.id) > 0;
  end if;

  v_status := case when v_ada_stok then 'diproses' else 'menunggu_pengadaan' end;
  v_approval := case when v_ada_stok and not v_butuh_approval then 'tidak_perlu' else 'menunggu' end;

  update public.tickets
  set status = v_status,
      stock_kode = p_stock_kode,
      barang_nama = v_nama,
      barang_alasan = v_alasan,
      barang_diputuskan_oleh = p_aktor_id,
      barang_diputuskan_pada = pg_catalog.now(),
      approval_status = v_approval,
      approval_oleh = null,
      approval_pada = null,
      approval_catatan = null,
      estimasi_pengadaan = case when v_ada_stok then null else (
        pg_catalog.date_trunc('month', pg_catalog.now() at time zone 'Asia/Jakarta')
        + interval '1 month'
      )::date end
  where id = p_ticket_id;

  if v_ada_stok then
    insert into public.stock_reservations (stock_id, ticket_id)
    values (v_stock.id, p_ticket_id)
    on conflict (ticket_id) do update
      set status = 'aktif',
          stock_id = excluded.stock_id,
          diperbarui_pada = pg_catalog.now();
  end if;

  insert into public.ticket_events (ticket_id, aktor_id, jenis, dari, ke)
  values (p_ticket_id, p_aktor_id, 'barang', null, v_nama);
  if v_status <> v_ticket.status then
    insert into public.ticket_events (ticket_id, aktor_id, jenis, dari, ke)
    values (p_ticket_id, p_aktor_id, 'status', v_ticket.status, v_status);
  end if;

  return jsonb_build_object('status', v_status, 'approval_status', v_approval, 'barang_nama', v_nama);
end;
$$;

revoke all on function public.putuskan_barang_tiket(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.putuskan_barang_tiket(uuid, uuid, text, text, text) to service_role;

-- 5. IT membatalkan kebutuhan barang (ada solusi lain).
create or replace function public.batal_barang_tiket(p_ticket_id uuid, p_aktor_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.tickets%rowtype;
  v_peran text;
begin
  select peran into v_peran from public.users where id = p_aktor_id;
  if v_peran is null or v_peran not in ('it', 'admin') then
    raise exception 'Hanya IT atau admin yang memutuskan kebutuhan barang.' using errcode = 'P0001';
  end if;

  select * into v_ticket from public.tickets where id = p_ticket_id for update;
  if not found then
    raise exception 'Tiket tidak ditemukan.' using errcode = 'P0001';
  end if;
  if v_peran <> 'admin' and v_ticket.it_id is distinct from p_aktor_id then
    raise exception 'Hanya IT yang memegang tiket ini yang bisa membatalkan.' using errcode = 'P0001';
  end if;
  if v_ticket.status in ('selesai', 'ditutup')
     or not (
       v_ticket.status = 'menunggu_pengadaan'
       or v_ticket.approval_status = 'menunggu'
       or exists (
         select 1 from public.stock_reservations
         where ticket_id = p_ticket_id and status = 'aktif'
       )
     ) then
    raise exception 'Tidak ada permintaan barang yang bisa dibatalkan.' using errcode = 'P0001';
  end if;

  update public.tickets
  set status = case
        when v_ticket.status <> 'menunggu_pengadaan' then v_ticket.status
        when v_ticket.it_id is null then 'baru'
        else 'diproses'
      end,
      stock_kode = null,
      barang_nama = null,
      barang_alasan = null,
      barang_diputuskan_oleh = null,
      barang_diputuskan_pada = null,
      estimasi_pengadaan = null,
      approval_status = 'tidak_perlu',
      approval_oleh = null,
      approval_pada = null,
      approval_catatan = null
  where id = p_ticket_id;

  insert into public.ticket_events (ticket_id, aktor_id, jenis, dari, ke)
  values (p_ticket_id, p_aktor_id, 'barang', v_ticket.barang_nama, 'dibatalkan');
  if v_ticket.status = 'menunggu_pengadaan' then
    insert into public.ticket_events (ticket_id, aktor_id, jenis, dari, ke)
    values (p_ticket_id, p_aktor_id, 'status', 'menunggu_pengadaan',
      case when v_ticket.it_id is null then 'baru' else 'diproses' end);
  end if;
end;
$$;

revoke all on function public.batal_barang_tiket(uuid, uuid) from public, anon, authenticated;
grant execute on function public.batal_barang_tiket(uuid, uuid) to service_role;

-- 6. Stok keluar untuk tiket hanya untuk barang yang diputuskan IT dan tidak
--    sedang menunggu (atau ditolak) GA. Selebihnya sama dengan 0042.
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
  v_tiket_kode text;
  v_tiket_approval text;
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
      select t.stock_kode, t.approval_status
      into v_tiket_kode, v_tiket_approval
      from public.tickets t
      where t.id = p_ticket_id;

      if v_tiket_kode is distinct from p_kode then
        raise exception 'IT belum memutuskan tiket ini butuh %.', v_stock.nama
          using errcode = 'P0001';
      end if;
      if v_tiket_approval in ('menunggu', 'ditolak') then
        raise exception 'Barang untuk tiket ini belum disetujui GA/Admin.'
          using errcode = 'P0001';
      end if;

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

-- 7. Barang datang: tiket kembali ke IT pemegangnya (tanpa pemegang: antrian).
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
    set status = case when t.it_id is null then 'baru' else 'diproses' end,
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

-- 8. Tiket yang sedang berjalan memakai aturan lama: barangnya dipilih otomatis
--    dari kategori, bukan oleh IT. Kembalikan ke keputusan IT, kecuali yang
--    barangnya sudah keluar dari stok. Reservasinya dilepas oleh trigger.
update public.tickets t
set stock_kode = null,
    approval_status = 'tidak_perlu',
    estimasi_pengadaan = null,
    status = case
      when t.status <> 'menunggu_pengadaan' then t.status
      when t.it_id is null then 'baru'
      else 'diproses'
    end
where t.status not in ('selesai', 'ditutup')
  and t.barang_diputuskan_pada is null
  and (t.stock_kode is not null or t.approval_status = 'menunggu' or t.status = 'menunggu_pengadaan')
  and not exists (
    select 1 from public.stock_movements m
    where m.ticket_id = t.id and m.jenis = 'keluar'
  );

-- 9. Barang yang keluar sebelum tiketnya memesan stok (terjadi di aturan lama)
--    meninggalkan pesanan kedua yang tidak akan dipakai. Tandai sudah dipakai
--    supaya stoknya bebas lagi dan pemakaian tidak tercatat dua kali.
update public.stock_reservations r
set status = 'dipakai',
    diperbarui_pada = now()
where r.status = 'aktif'
  and exists (
    select 1 from public.stock_movements m
    where m.ticket_id = r.ticket_id
      and m.stock_id = r.stock_id
      and m.jenis = 'keluar'
  );
