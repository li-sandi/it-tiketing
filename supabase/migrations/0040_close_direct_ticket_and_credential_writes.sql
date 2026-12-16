-- 0040: tutup sisa jalur tulis langsung lewat PostgREST (audit 8 Des 2026, P0 #4).
--
-- 1. User login tidak lagi bisa INSERT tiket langsung. Pembuatan tiket lewat
--    POST /api/tiket (validasi, prioritas dihitung server, batas pemakaian),
--    yang menulis dengan service role.
-- 2. Pemilik tiket tidak lagi bisa INSERT/UPDATE remote_credentials langsung.
--    Sebelumnya kolom password_terenkripsi bisa diisi teks biasa dan
--    kedaluwarsa_pada bisa diundur sesukanya. Semua penulisan kredensial
--    sudah lewat /api/tiket/remote-credentials (service role, terenkripsi).
--
-- IT/admin tetap bisa UPDATE tiket (alur kerja di halaman tiket) dan
-- membaca sesuai policy yang ada. Service role tidak terpengaruh.

drop policy if exists "Users can create own new tickets" on public.tickets;
drop policy if exists tickets_user_insert on public.tickets;
revoke insert on table public.tickets from authenticated;

drop policy if exists "Ticket owners can update own remote credentials" on public.remote_credentials;
drop policy if exists "Ticket owners can add remote IDs" on public.remote_credentials;
drop policy if exists remote_insert_owner on public.remote_credentials;
revoke insert, update on table public.remote_credentials from authenticated;

-- Hak kolom (grant update (...) di 0032) tidak ikut dicabut oleh revoke tabel.
do $$
declare
  v_cols text;
begin
  select string_agg(distinct quote_ident(column_name), ', ')
  into v_cols
  from information_schema.column_privileges
  where table_schema = 'public'
    and table_name = 'remote_credentials'
    and grantee = 'authenticated'
    and privilege_type in ('INSERT', 'UPDATE');

  if v_cols is not null then
    execute format('revoke insert (%s), update (%s) on public.remote_credentials from authenticated', v_cols, v_cols);
  end if;

  select string_agg(distinct quote_ident(column_name), ', ')
  into v_cols
  from information_schema.column_privileges
  where table_schema = 'public'
    and table_name = 'tickets'
    and grantee = 'authenticated'
    and privilege_type = 'INSERT';

  if v_cols is not null then
    execute format('revoke insert (%s) on public.tickets from authenticated', v_cols);
  end if;
end;
$$;
