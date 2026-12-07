-- ============================================================================
-- LensFlow Studio — Supabase schema + Row-Level Security
-- Paste into Supabase → SQL Editor → Run.  Safe to run again (idempotent).
-- ============================================================================

-- 1. Studio profiles (one per login)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  studio_name text not null default 'My Photo Studio',
  is_approved boolean not null default true,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
-- Selling access? change "true" to "false" below, re-run, then set is_approved = true per paying customer
alter table public.profiles alter column is_approved set default true;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, studio_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'studio_name', 'My Photo Studio'))
  on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Create profiles for any users that signed up before this script ran
insert into public.profiles (id, email, studio_name)
select id, email, coalesce(raw_user_meta_data->>'studio_name', 'My Photo Studio') from auth.users
on conflict (id) do nothing;

-- 2. Crew roster
create table if not exists public.crew_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  role text not null default 'Photographer',
  phone text default '',
  day_rate integer not null default 0,
  notes text default '',
  created_at timestamptz not null default now()
);

-- 3. Client bookings
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_name text not null,
  client_phone text default '',
  event_type text not null default 'Barat',
  event_date date not null,
  reporting_time text default '19:00',
  venue text not null default '',
  requirements text default '',
  total_price integer not null default 0,
  advance_paid integer not null default 0,
  created_at timestamptz not null default now()
);

-- 4. Crew slots per booking
create table if not exists public.event_slots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  role text not null default 'Photographer',
  crew_id uuid references public.crew_members(id) on delete set null,
  status text not null default 'unassigned' check (status in ('unassigned', 'pending', 'confirmed', 'declined')),
  note text default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_events_user_date on public.events (user_id, event_date);
create index if not exists idx_slots_event on public.event_slots (event_id);
create index if not exists idx_slots_crew on public.event_slots (crew_id);
create index if not exists idx_crew_user on public.crew_members (user_id);

-- ============================================================================
-- SECURITY: each studio sees only its own rows; unapproved accounts are locked
-- at the database level (not just hidden in the UI).
-- ============================================================================
create or replace function public.is_approved()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_approved from public.profiles where id = auth.uid()), false);
$$;

alter table public.profiles     enable row level security;
alter table public.crew_members enable row level security;
alter table public.events       enable row level security;
alter table public.event_slots  enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can update own studio name" on public.profiles;
drop policy if exists "Users manage only their own crew" on public.crew_members;
drop policy if exists "Users manage only their own events" on public.events;
drop policy if exists "Users manage only their own event slots" on public.event_slots;
drop policy if exists "own profile read" on public.profiles;
drop policy if exists "own profile update" on public.profiles;
drop policy if exists "own crew" on public.crew_members;
drop policy if exists "own events" on public.events;
drop policy if exists "own slots" on public.event_slots;

create policy "own profile read" on public.profiles for select
  using ((select auth.uid()) = id);
create policy "own profile update" on public.profiles for update
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Users may rename their studio but can NOT approve themselves or make themselves admin
revoke update on public.profiles from anon, authenticated;
grant update (studio_name) on public.profiles to authenticated;

create policy "own crew" on public.crew_members for all
  using ((select auth.uid()) = user_id and (select public.is_approved()))
  with check ((select auth.uid()) = user_id and (select public.is_approved()));

create policy "own events" on public.events for all
  using ((select auth.uid()) = user_id and (select public.is_approved()))
  with check ((select auth.uid()) = user_id and (select public.is_approved()));

create policy "own slots" on public.event_slots for all
  using ((select auth.uid()) = user_id and (select public.is_approved()))
  with check ((select auth.uid()) = user_id and (select public.is_approved()));
