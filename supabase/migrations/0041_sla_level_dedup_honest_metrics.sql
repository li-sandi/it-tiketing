-- 0041: ketepatan SLA (audit 8 Des 2026, bagian "Kebenaran SLA & data").
--
-- 1. Dedup notifikasi SLA per level. Sebelumnya kunci unik hanya
--    (tiket, jenis, penerima), jadi setelah tiket naik prioritas (aging) atau
--    batasnya bergeser, pengingat berikutnya tidak pernah terkirim.
--    Sekarang ada level_key (mis. "P1@2026-12-15T10:00:00Z").
-- 2. Batas resolusi awal dicatat saat tiket dibuat (sla_resolusi_batas_awal),
--    supaya laporan kepatuhan tidak menilai terhadap batas yang sudah diundur
--    oleh aging atau reset pengadaan.
-- 3. add_working_days_wib membaca hari kerja dari settings.working_hours
--    (sebelumnya Sabtu–Minggu ditulis mati).

-- 1. level_key
alter table public.telegram_notification_deliveries
  add column if not exists level_key text not null default '';

-- Nama unik lama dibuat otomatis (dan terpotong 63 karakter); cari lewat definisinya.
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.telegram_notification_deliveries'::regclass
      and contype = 'u'
      and conname <> 'telegram_notification_deliveries_level_unique'
  loop
    execute format('alter table public.telegram_notification_deliveries drop constraint %I', c.conname);
  end loop;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'telegram_notification_deliveries_level_unique'
  ) then
    alter table public.telegram_notification_deliveries
      add constraint telegram_notification_deliveries_level_unique
      unique (ticket_id, notification_type, recipient_chat_id, level_key);
  end if;
end;
$$;

drop function if exists public.claim_telegram_notification(uuid, text, text);
drop function if exists public.finish_telegram_notification(uuid, text, text, boolean, text);

create or replace function public.claim_telegram_notification(
  p_ticket_id uuid,
  p_notification_type text,
  p_recipient_chat_id text,
  p_level_key text default ''
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  claimed_id uuid;
begin
  insert into public.telegram_notification_deliveries (
    ticket_id,
    notification_type,
    recipient_chat_id,
    level_key
  )
  values (
    p_ticket_id,
    p_notification_type,
    p_recipient_chat_id,
    coalesce(p_level_key, '')
  )
  on conflict (ticket_id, notification_type, recipient_chat_id, level_key)
  do update set
    status = 'sending',
    attempts = public.telegram_notification_deliveries.attempts + 1,
    last_error = null,
    updated_at = now()
  where public.telegram_notification_deliveries.status = 'failed'
    or (
      public.telegram_notification_deliveries.status = 'sending'
      and public.telegram_notification_deliveries.updated_at < now() - interval '2 minutes'
    )
  returning id into claimed_id;

  return claimed_id is not null;
end
$$;

create or replace function public.finish_telegram_notification(
  p_ticket_id uuid,
  p_notification_type text,
  p_recipient_chat_id text,
  p_sent boolean,
  p_error text default null,
  p_level_key text default ''
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.telegram_notification_deliveries
  set status = case when p_sent then 'sent' else 'failed' end,
      last_error = case when p_sent then null else left(p_error, 1000) end,
      sent_at = case when p_sent then now() else sent_at end,
      updated_at = now()
  where ticket_id = p_ticket_id
    and notification_type = p_notification_type
    and recipient_chat_id = p_recipient_chat_id
    and level_key = coalesce(p_level_key, '')
    and status = 'sending';

  return found;
end
$$;

revoke all on function public.claim_telegram_notification(uuid, text, text, text)
  from public, anon, authenticated;
revoke all on function public.finish_telegram_notification(uuid, text, text, boolean, text, text)
  from public, anon, authenticated;
grant execute on function public.claim_telegram_notification(uuid, text, text, text)
  to service_role;
grant execute on function public.finish_telegram_notification(uuid, text, text, boolean, text, text)
  to service_role;

-- 2. Batas resolusi awal
alter table public.tickets
  add column if not exists sla_resolusi_batas_awal timestamptz;

-- Tiket lama: batas yang ada sekarang adalah perkiraan terbaik.
update public.tickets
set sla_resolusi_batas_awal = sla_resolusi_batas
where sla_resolusi_batas_awal is null
  and sla_resolusi_batas is not null;

create or replace function public.catat_sla_resolusi_awal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.sla_resolusi_batas_awal := new.sla_resolusi_batas;
  return new;
end;
$$;

revoke all on function public.catat_sla_resolusi_awal() from public, anon, authenticated;

-- Trigger BEFORE berjalan urut nama; "zz" memastikan ini setelah set_sla_batas
-- dan penundaan antrian luar jam kerja (0039).
drop trigger if exists trg_zz_catat_sla_resolusi_awal on public.tickets;
create trigger trg_zz_catat_sla_resolusi_awal
  before insert on public.tickets
  for each row execute function public.catat_sla_resolusi_awal();

-- Kolom baru di tickets perlu grant SELECT sendiri (lihat 0037).
grant select (sla_resolusi_batas_awal) on public.tickets to authenticated;

-- 3. Hari kerja dari pengaturan
create or replace function public.add_working_days_wib(
  p_start timestamptz,
  p_days integer
)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  local_ts timestamp;
  local_time time;
  candidate_date date;
  remaining integer := greatest(p_days, 0);
  cfg jsonb := '{}'::jsonb;
  holidays jsonb;
  workdays jsonb;
  guard integer := 0;
begin
  if remaining = 0 then
    return p_start;
  end if;

  select coalesce(nilai, '{}'::jsonb)
  into cfg
  from public.settings
  where kunci = 'working_hours';

  cfg := coalesce(cfg, '{}'::jsonb);
  holidays := case
    when jsonb_typeof(cfg -> 'holidays') = 'array' then cfg -> 'holidays'
    else '[]'::jsonb end;
  workdays := case
    when jsonb_typeof(cfg -> 'workdays') = 'array'
     and jsonb_array_length(cfg -> 'workdays') > 0
    then cfg -> 'workdays' else '[1,2,3,4,5]'::jsonb end;

  local_ts := p_start at time zone 'Asia/Jakarta';
  local_time := local_ts::time;
  candidate_date := local_ts::date;

  -- guard: pengaturan rusak (mis. semua tanggal libur) tidak boleh membuat loop tanpa akhir.
  while remaining > 0 and guard < 366 loop
    candidate_date := candidate_date + 1;
    guard := guard + 1;
    if workdays @> pg_catalog.to_jsonb(extract(dow from candidate_date)::integer)
       and not (holidays ? pg_catalog.to_char(candidate_date, 'YYYY-MM-DD')) then
      remaining := remaining - 1;
    end if;
  end loop;

  return (candidate_date::timestamp + local_time) at time zone 'Asia/Jakarta';
end;
$$;

revoke all on function public.add_working_days_wib(timestamptz, integer)
  from public, anon, authenticated;
grant execute on function public.add_working_days_wib(timestamptz, integer)
  to service_role;
