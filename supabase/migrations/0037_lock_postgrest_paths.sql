-- 0037 (F2-2): kunci jalur PostgREST langsung.
--
-- Prinsip: anon tidak menulis apa pun lewat PostgREST (semua jalur publik
-- memakai service role di route server), authenticated hanya punya hak yang
-- dipakai kode lewat client user, dan TRUNCATE (yang melewati RLS) dicabut.
-- Grant asli Supabase memberi anon/authenticated hak penuh di setiap tabel;
-- RLS jadi satu-satunya pagar. Migrasi ini menambah pagar kedua.

-- 1. Grant tabel.
do $$
declare
  t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute format('revoke truncate, references, trigger on table public.%I from anon, authenticated', t.relname);
    execute format('revoke insert, update, delete on table public.%I from anon', t.relname);
    -- Satu-satunya DELETE lewat client user: berhenti langganan push.
    if t.relname <> 'push_subscriptions' then
      execute format('revoke delete on table public.%I from authenticated', t.relname);
    end if;
  end loop;
end;
$$;

-- Hak INSERT/UPDATE kolom milik anon ikut dicabut (revoke tabel tidak menyentuhnya).
do $$
declare
  c record;
begin
  for c in
    select distinct table_name, privilege_type
    from information_schema.column_privileges
    where table_schema = 'public'
      and grantee = 'anon'
      and privilege_type in ('INSERT', 'UPDATE', 'REFERENCES')
  loop
    execute format(
      'revoke %s (%s) on public.%I from anon',
      c.privilege_type,
      (
        select string_agg(quote_ident(column_name), ', ')
        from information_schema.columns
        where table_schema = 'public' and table_name = c.table_name
      ),
      c.table_name
    );
  end loop;
end;
$$;

-- 2. tickets.akses_token hanya dibaca service role (link status publik).
-- SELECT diberikan per kolom; kolom baru di tickets perlu grant SELECT sendiri.
revoke select on table public.tickets from anon, authenticated;
do $$
declare
  v_cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
  into v_cols
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'tickets'
    and column_name <> 'akses_token';

  execute format('revoke select (%s, akses_token) on public.tickets from anon, authenticated', v_cols);
  execute format('grant select (%s) on public.tickets to authenticated', v_cols);
end;
$$;

-- 3. Policy lama berperan `public` (hanya ada di live, dibuat di luar migrasi).
-- Dua ini longgar dan sudah punya pengganti yang benar:
--   att_insert_owner    : pemilik bisa menambah lampiran jenis apa pun (pengganti hanya 'foto')
--   remote_insert_owner : duplikat "Ticket owners can add remote IDs"
drop policy if exists att_insert_owner on public.attachments;
drop policy if exists remote_insert_owner on public.remote_credentials;

-- Sisanya masih dipakai halaman (mis. antrian membaca it_status lewat client
-- user), jadi dipertahankan tapi dipersempit ke authenticated. Ini juga
-- menutup baca anonim lewat site_read_all dan it_schedule_read (using true).
do $$
declare
  p record;
begin
  for p in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public' and roles = '{public}'
  loop
    execute format('alter policy %I on public.%I to authenticated', p.policyname, p.tablename);
  end loop;
end;
$$;
