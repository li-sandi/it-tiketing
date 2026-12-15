-- 0038: Aturan antrian tiket di luar jam kerja (08.00-17.00 WIB).
--
-- - Tiket yang bisa ditangani remote/internet tetap langsung masuk antrian.
-- - Tiket yang butuh cek hardware (kategori wajib nomor aset, dan kategorinya
--   tidak bisa remote atau pelapor memilih penanganan onsite) yang dibuat di
--   luar jam kerja ditahan sampai jam kerja berikutnya. Waktunya disimpan di
--   tickets.antri_mulai, dan batas SLA respon/resolusi dihitung dari waktu itu
--   supaya tiket tidak dianggap terlambat semalaman.
--
-- Jam kerja dibaca dari settings.working_hours (jam_mulai, jam_selesai,
-- workdays 0=Minggu..6=Sabtu, holidays YYYY-MM-DD). Mirror TypeScript:
-- lib/antrian-jam-kerja.ts.

-- 1. Kolom baru
alter table public.tickets
  add column if not exists antri_mulai timestamptz;

comment on column public.tickets.antri_mulai is
  'Waktu tiket mulai tampil di antrian IT. Null = langsung. Diisi trigger untuk tiket cek hardware di luar jam kerja.';

-- Kolom tickets diberi SELECT per kolom (0037); INSERT/UPDATE sengaja tidak
-- diberikan ke authenticated, jadi hanya trigger yang mengisinya.
grant select (antri_mulai) on public.tickets to authenticated;

create index if not exists tickets_antri_mulai_baru_idx
  on public.tickets (antri_mulai)
  where status = 'baru' and antri_mulai is not null;

-- 2. Jam kerja default (nilai yang sudah ada tidak ditimpa)
update public.settings
set nilai = jsonb_build_object('jam_mulai', '08:00', 'jam_selesai', '17:00') || nilai,
    deskripsi = 'Hari kerja (0=Minggu..6=Sabtu), jam kerja WIB, dan daftar tanggal libur nasional (YYYY-MM-DD) untuk SLA dan antrian di luar jam kerja.'
where kunci = 'working_hours';

-- 3. Helper: awal jam kerja berikutnya (atau p_ts sendiri bila masih jam kerja)
create or replace function public.mulai_jam_kerja_berikutnya_wib(p_ts timestamptz)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cfg jsonb;
  holidays jsonb;
  workdays jsonb;
  jam_mulai time := time '08:00';
  jam_selesai time := time '17:00';
  local_ts timestamp;
  d date;
  i integer;
begin
  select nilai into cfg from public.settings where kunci = 'working_hours';
  cfg := coalesce(cfg, '{}'::jsonb);

  holidays := case when jsonb_typeof(cfg -> 'holidays') = 'array'
    then cfg -> 'holidays' else '[]'::jsonb end;
  workdays := case
    when jsonb_typeof(cfg -> 'workdays') = 'array'
     and jsonb_array_length(cfg -> 'workdays') > 0
    then cfg -> 'workdays' else '[1,2,3,4,5]'::jsonb end;

  if coalesce(cfg ->> 'jam_mulai', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     and coalesce(cfg ->> 'jam_selesai', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     and (cfg ->> 'jam_mulai')::time < (cfg ->> 'jam_selesai')::time then
    jam_mulai := (cfg ->> 'jam_mulai')::time;
    jam_selesai := (cfg ->> 'jam_selesai')::time;
  end if;

  local_ts := p_ts at time zone 'Asia/Jakarta';
  d := local_ts::date;

  if workdays @> pg_catalog.to_jsonb(extract(dow from d)::integer)
     and not (holidays ? pg_catalog.to_char(d, 'YYYY-MM-DD'))
     and local_ts::time < jam_selesai then
    if local_ts::time >= jam_mulai then
      return p_ts;
    end if;
    return (d + jam_mulai) at time zone 'Asia/Jakarta';
  end if;

  for i in 1..60 loop
    d := d + 1;
    if workdays @> pg_catalog.to_jsonb(extract(dow from d)::integer)
       and not (holidays ? pg_catalog.to_char(d, 'YYYY-MM-DD')) then
      return (d + jam_mulai) at time zone 'Asia/Jakarta';
    end if;
  end loop;

  -- Konfigurasi tanpa hari kerja yang valid: jangan menahan tiket.
  return p_ts;
end;
$$;

revoke all on function public.mulai_jam_kerja_berikutnya_wib(timestamptz)
  from public, anon, authenticated;
grant execute on function public.mulai_jam_kerja_berikutnya_wib(timestamptz)
  to service_role;

-- 4. Trigger: tunda tiket cek hardware di luar jam kerja
create or replace function public.tunda_antrian_luar_jam_kerja()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  kat_butuh_aset boolean;
  kat_bisa_remote boolean;
  mulai timestamptz;
  geser interval;
begin
  -- Tidak pernah menerima nilai dari pemanggil.
  new.antri_mulai := null;

  -- Tiket yang langsung berstatus lain (mis. menunggu_pengadaan) tidak diubah.
  if new.status is distinct from 'baru' then
    return new;
  end if;

  select coalesce(butuh_aset, false), coalesce(bisa_remote, false)
  into kat_butuh_aset, kat_bisa_remote
  from public.categories
  where id = new.category_id;

  if not coalesce(kat_butuh_aset, false) then
    return new;
  end if;
  if kat_bisa_remote and new.penanganan is distinct from 'onsite' then
    return new;
  end if;

  mulai := public.mulai_jam_kerja_berikutnya_wib(new.dibuat_pada);
  if mulai <= new.dibuat_pada then
    return new;
  end if;

  new.antri_mulai := mulai;
  geser := mulai - new.dibuat_pada;

  if new.sla_respon_batas is not null then
    new.sla_respon_batas := new.sla_respon_batas + geser;
  end if;
  if new.prioritas = 'P3' then
    new.sla_resolusi_batas := public.add_working_days_wib(mulai, 1);
  elsif new.sla_resolusi_batas is not null then
    new.sla_resolusi_batas := new.sla_resolusi_batas + geser;
  end if;

  return new;
end;
$$;

revoke all on function public.tunda_antrian_luar_jam_kerja()
  from public, anon, authenticated;

-- Nama diawali "trg_tunda" supaya berjalan sesudah trg_set_sla_batas
-- (trigger BEFORE yang sama dijalankan urut abjad).
drop trigger if exists trg_tunda_antrian_luar_jam_kerja on public.tickets;
create trigger trg_tunda_antrian_luar_jam_kerja
before insert on public.tickets
for each row
execute function public.tunda_antrian_luar_jam_kerja();
