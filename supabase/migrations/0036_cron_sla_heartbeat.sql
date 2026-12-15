-- 0036 (F2-1): pemicu cron SLA dipindah ke database + heartbeat + alarm.
--
-- Sebelumnya cron SLA dipicu GitHub Actions, yang gagal setiap run karena
-- CRON_BASE_URL tidak diset, dan GitHub hanya menjalankannya tiap beberapa jam.
-- Sekarang pg_cron memanggil endpoint app lewat pg_net. Endpoint mencatat
-- heartbeat saat sukses; job ketiga mengirim alarm Telegram langsung dari
-- database kalau heartbeat sla-check basi lebih dari 10 menit.
--
-- Rahasia TIDAK ada di file ini. Pemilik mengisinya di Supabase Vault
-- (Dashboard > Project Settings > Vault) dengan nama:
--   cron_base_url           origin app, contoh https://contoh.vercel.app
--   cron_secret             sama dengan env CRON_SECRET di app
--   telegram_bot_token      token bot untuk alarm
--   telegram_alarm_chat_id  chat/grup yang menerima alarm
-- Opsional: telegram_api_base (default https://api.telegram.org), untuk uji lokal.
-- Selama secret belum diisi, job berjalan tetapi tidak memanggil apa pun.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table if not exists public.cron_heartbeats (
  job text primary key,
  terakhir_ok timestamptz,
  terakhir_error timestamptz,
  pesan_error text,
  alarm_terkirim_pada timestamptz,
  diperbarui_pada timestamptz not null default now()
);

alter table public.cron_heartbeats enable row level security;
revoke all on table public.cron_heartbeats from anon, authenticated;

-- Titik awal: kalau endpoint tidak pernah sukses, alarm menyala 10 menit setelah migrasi.
insert into public.cron_heartbeats (job, terakhir_ok)
values ('sla-check', now()), ('auto-close', now())
on conflict (job) do nothing;

create or replace function public.cron_vault_secret(p_name text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select nullif(trim(decrypted_secret), '')
  from vault.decrypted_secrets
  where name = p_name
  limit 1
$$;

create or replace function public.cron_call_endpoint(p_path text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base text := public.cron_vault_secret('cron_base_url');
  v_secret text := public.cron_vault_secret('cron_secret');
begin
  if v_base is null or v_secret is null then
    raise log 'cron_call_endpoint %: cron_base_url/cron_secret belum diisi di Vault', p_path;
    return null;
  end if;

  return net.http_get(
    url := rtrim(v_base, '/') || p_path,
    headers := jsonb_build_object('x-cron-secret', v_secret),
    timeout_milliseconds := 60000
  );
end;
$$;

create or replace function public.cron_check_heartbeat(
  p_job text default 'sla-check',
  p_stale interval default interval '10 minutes',
  p_repeat interval default interval '60 minutes'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.cron_heartbeats;
  v_token text := public.cron_vault_secret('telegram_bot_token');
  v_chat text := public.cron_vault_secret('telegram_alarm_chat_id');
  v_api text := coalesce(public.cron_vault_secret('telegram_api_base'), 'https://api.telegram.org');
  v_text text;
begin
  select * into v_row from public.cron_heartbeats where job = p_job for update;

  if not found
     or coalesce(v_row.terakhir_ok, '-infinity') >= now() - p_stale
     or coalesce(v_row.alarm_terkirim_pada, '-infinity') >= now() - p_repeat then
    return false;
  end if;

  if v_token is null or v_chat is null then
    raise log 'cron_check_heartbeat %: basi, tetapi token/chat alarm belum diisi di Vault', p_job;
    return false;
  end if;

  v_text := format(
    E'ALARM cron %s tidak sukses sejak %s WIB.\nError terakhir: %s',
    p_job,
    coalesce(to_char(v_row.terakhir_ok at time zone 'Asia/Jakarta', 'DD Mon HH24:MI'), 'belum pernah'),
    coalesce(left(v_row.pesan_error, 200), '-')
  );

  perform net.http_post(
    url := rtrim(v_api, '/') || '/bot' || v_token || '/sendMessage',
    body := jsonb_build_object('chat_id', v_chat, 'text', v_text),
    headers := jsonb_build_object('Content-Type', 'application/json'),
    timeout_milliseconds := 10000
  );

  update public.cron_heartbeats
  set alarm_terkirim_pada = now()
  where job = p_job;

  return true;
end;
$$;

revoke all on function public.cron_vault_secret(text) from public, anon, authenticated;
revoke all on function public.cron_call_endpoint(text) from public, anon, authenticated;
revoke all on function public.cron_check_heartbeat(text, interval, interval) from public, anon, authenticated;

-- cron.schedule dengan nama yang sama memperbarui job yang ada (idempoten).
select cron.schedule('sla-check', '* * * * *', $$select public.cron_call_endpoint('/api/cron/sla-check')$$);
select cron.schedule('auto-close', '*/15 * * * *', $$select public.cron_call_endpoint('/api/cron/auto-close')$$);
select cron.schedule('heartbeat-alarm', '*/5 * * * *', $$select public.cron_check_heartbeat('sla-check')$$);
