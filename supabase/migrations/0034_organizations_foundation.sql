-- 0034 — Multi-tenant foundation, step 1 (additive only).
--
-- DRAFT: test on the local Supabase stack first. Do NOT apply to the live
-- project until the local run and the checks in docs/SAAS_MULTI_TENANT.md pass.
--
-- What this step does:
--   * adds organizations and memberships;
--   * creates the default organization for the current (Debito Jogja) install;
--   * adds org_id to every business table, backfilled to the default org, with
--     a column DEFAULT so the current app keeps inserting without code changes;
--   * copies users.peran into memberships.
--
-- What it deliberately does NOT do yet (later steps, together with app code):
--   * change RLS policies to filter by org_id;
--   * make unique keys per org (settings.kunci, assets.nomor_aset,
--     inventory_stocks.kode, tickets.nomor_tiket), because the app upserts on
--     those columns and would break;
--   * drop the column DEFAULT on org_id.


-- ============ ORGANIZATIONS ============
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  nama text not null check (char_length(nama) between 2 and 120),
  zona_waktu text not null default 'Asia/Jakarta',
  prefiks_tiket text not null default 'TKT'
    check (prefiks_tiket ~ '^[A-Z0-9]{2,8}$'),
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now()
);

alter table public.organizations enable row level security;
revoke all on public.organizations from public, anon, authenticated;
grant all on public.organizations to service_role;

-- Fixed id so the column DEFAULT below can point at it.
insert into public.organizations (id, slug, nama, zona_waktu, prefiks_tiket)
values (
  '00000000-0000-4000-8000-000000000001',
  'debito-jogja',
  'Debito Jogja',
  'Asia/Jakarta',
  'TKT'
)
on conflict (id) do nothing;

-- ============ MEMBERSHIPS ============
create table if not exists public.memberships (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  peran text not null default 'user'
    check (peran in ('user', 'it', 'ga', 'admin')),
  dibuat_pada timestamptz not null default now(),
  primary key (org_id, user_id)
);

create index if not exists memberships_user_idx on public.memberships (user_id);

alter table public.memberships enable row level security;
revoke all on public.memberships from public, anon, authenticated;
grant all on public.memberships to service_role;
grant select on public.memberships to authenticated;

drop policy if exists "Members read own memberships" on public.memberships;
create policy "Members read own memberships"
  on public.memberships for select to authenticated
  using (user_id = (select auth.uid()));

insert into public.memberships (org_id, user_id, peran)
select '00000000-0000-4000-8000-000000000001', u.id, u.peran
from public.users u
on conflict (org_id, user_id) do nothing;

-- Organizations a signed-in user belongs to. SECURITY DEFINER so RLS policies
-- in the next step can call it without recursing into memberships policies.
create or replace function public.user_org_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select org_id from public.memberships where user_id = auth.uid();
$$;

revoke all on function public.user_org_ids() from public, anon;
grant execute on function public.user_org_ids() to authenticated, service_role;

drop policy if exists "Members read their organizations" on public.organizations;
grant select on public.organizations to authenticated;
create policy "Members read their organizations"
  on public.organizations for select to authenticated
  using (id in (select public.user_org_ids()));

-- ============ org_id ON BUSINESS TABLES ============
do $$
declare
  tabel text;
  tabel_tenant text[] := array[
    'sites',
    'categories',
    'tickets',
    'ticket_events',
    'ticket_comments',
    'attachments',
    'remote_credentials',
    'it_status',
    'it_schedule',
    'assets',
    'knowledge_articles',
    'inventory_stocks',
    'stock_movements',
    'settings',
    'in_app_notifications',
    'notification_logs',
    'admin_audit_logs'
  ];
begin
  foreach tabel in array tabel_tenant loop
    if to_regclass(format('public.%I', tabel)) is null then
      raise notice 'Lewati %, tabel tidak ada', tabel;
      continue;
    end if;

    execute format(
      'alter table public.%I add column if not exists org_id uuid '
      'default ''00000000-0000-4000-8000-000000000001'' '
      'references public.organizations(id) on delete cascade',
      tabel
    );
    execute format(
      'update public.%I set org_id = ''00000000-0000-4000-8000-000000000001'' '
      'where org_id is null',
      tabel
    );
    execute format('alter table public.%I alter column org_id set not null', tabel);
    execute format(
      'create index if not exists %I on public.%I (org_id)',
      tabel || '_org_idx',
      tabel
    );
  end loop;
end
$$;


-- Transition period: the app still writes users.peran. Mirror it into the
-- default organization's membership so new and re-roled users stay in sync.
-- Drop this trigger once the app writes memberships directly (step 2).
create or replace function public.sync_default_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.memberships (org_id, user_id, peran)
  values ('00000000-0000-4000-8000-000000000001', new.id, new.peran)
  on conflict (org_id, user_id) do update set peran = excluded.peran;
  return new;
end;
$$;

revoke all on function public.sync_default_membership() from public, anon, authenticated;

drop trigger if exists trg_sync_default_membership on public.users;
create trigger trg_sync_default_membership
after insert or update of peran on public.users
for each row execute function public.sync_default_membership();
