-- 0045: alarm heartbeat juga untuk auto-close dan backup harian.
--
-- 0036 hanya memantau sla-check. Job ini menambah dua pemantau dengan fungsi
-- yang sama (public.cron_check_heartbeat), jadi tetap butuh secret Vault
-- telegram_bot_token dan telegram_alarm_chat_id.
--   auto-close : dipanggil pg_cron tiap 15 menit; alarm kalau tidak sukses 40 menit.
--   db-backup  : dicatat workflow .github/workflows/db-backup.yml setelah backup
--                sukses; alarm kalau basi 26 jam, diulang tiap 12 jam.
-- Baris db-backup sengaja tidak dibuat di sini: alarm baru aktif setelah backup
-- pertama sukses, supaya tidak berbunyi sebelum secret GitHub diisi.

select cron.schedule(
  'heartbeat-alarm-auto-close',
  '*/5 * * * *',
  $$select public.cron_check_heartbeat('auto-close', interval '40 minutes')$$
);

select cron.schedule(
  'heartbeat-alarm-db-backup',
  '17 * * * *',
  $$select public.cron_check_heartbeat('db-backup', interval '26 hours', interval '12 hours')$$
);
