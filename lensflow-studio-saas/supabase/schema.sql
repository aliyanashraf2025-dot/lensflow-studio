-- ============================================================================
-- LensFlow Studio — Supabase Postgres Schema + Row-Level Security (RLS)
-- Run this entire script once in your Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Studio Profiles (linked to Supabase Auth users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  studio_name text not null default 'My Photo Studio',
  -- Set default to false if you want to manually approve paid buyers before access
  is_approved boolean not null default true,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- Automatically create a profile row when a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, studio_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'studio_name', 'My Photo Studio')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Freelance Crew Roster (Private per studio account)
create table if not exists public.crew_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null,
  role text not null default 'Photographer',
  phone text default '',
  day_rate integer not null default 0,
  notes text default '',
  created_at timestamptz not null default now()
);

-- 3. Client Events (Private per studio account)
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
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

-- 4. Event Crew Slots (Tracks required roles, assigned freelancer, & confirmation status)
create table if not exists public.event_slots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  event_id uuid not null references public.events(id) on delete cascade,
  role text not null default 'Photographer',
  crew_id uuid references public.crew_members(id) on delete set null,
  status text not null default 'unassigned'
    check (status in ('unassigned', 'pending', 'confirmed', 'declined')),
  note text default '',
  created_at timestamptz not null default now()
);

-- Helpful indexes for fast date & crew lookups
create index if not exists idx_events_user_date on public.events (user_id, event_date);
create index if not exists idx_slots_event on public.event_slots (event_id);
create index if not exists idx_slots_crew on public.event_slots (crew_id);

-- ============================================================================
-- ROW-LEVEL SECURITY (100% Data Isolation Between Studio Accounts)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.crew_members enable row level security;
alter table public.events enable row level security;
alter table public.event_slots enable row level security;

-- Profiles policies
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own studio name"
  on public.profiles for update
  using (auth.uid() = id);

-- Crew policies
create policy "Users manage only their own crew"
  on public.crew_members for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Events policies
create policy "Users manage only their own events"
  on public.events for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Event slots policies
create policy "Users manage only their own event slots"
  on public.event_slots for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
