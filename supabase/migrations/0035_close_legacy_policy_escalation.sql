-- 0035: tutup eskalasi peran lewat policy lama yang hanya ada di database live.
--
-- Cek read-only live (14 Des 2026) menemukan policy lama berperan `public`
-- yang tidak dibuat oleh migrasi mana pun di repo:
--   users_update_self   : user boleh UPDATE barisnya sendiri. Ditambah grant
--                         UPDATE(peran) ke authenticated, user biasa bisa
--                         mengubah peran dirinya jadi admin lewat PostgREST.
--   tickets_it_update   : pembuat tiket boleh UPDATE status/it_id tiketnya
--                         sendiri, melewati alur server action IT.
--   tickets_user_insert : duplikat longgar dari "Users can create own new tickets".
--   events_insert_it    : semua user login boleh menulis ticket_events ke tiket
--                         mana pun (WITH CHECK ... OR auth.uid() IS NOT NULL).
-- Policy pengganti yang benar sudah ada (0004/0021), jadi aplikasi tidak
-- bergantung pada policy lama ini. Di database lokal hasil replay migrasi
-- policy ini tidak ada, sehingga DROP ... IF EXISTS aman dan idempoten.

drop policy if exists users_update_self on public.users;
drop policy if exists tickets_it_update on public.tickets;
drop policy if exists tickets_user_insert on public.tickets;
drop policy if exists events_insert_it on public.ticket_events;

-- Semua penulisan public.users lewat service role (app/api/admin/users).
revoke insert, update, delete, truncate on table public.users from anon, authenticated;
revoke insert (id, site_id, peran, email, nama, telegram_id, vendor) on public.users from anon, authenticated;
revoke update (id, site_id, peran, email, nama, telegram_id, vendor) on public.users from anon, authenticated;

-- Lapisan kedua: peran hanya boleh diubah oleh service role / pemilik database,
-- walau suatu hari ada grant atau policy baru yang terlalu longgar.
create or replace function public.guard_users_peran_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.peran is distinct from old.peran
     and current_user in ('anon', 'authenticated') then
    raise exception 'peran hanya bisa diubah oleh admin lewat server'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_users_peran_change on public.users;
create trigger trg_guard_users_peran_change
before update of peran on public.users
for each row execute function public.guard_users_peran_change();
