-- Boardgame Night Planner - Supabase schema
-- NOTE: sicurezza minima con policy permissive sulla role public.
-- Adatta SOLO a un gruppo di amici. NON usare in produzione pubblica.

-- Extensions
create extension if not exists pgcrypto;

-- Tables
create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  password_hash text not null,
  is_admin boolean default false,
  is_active boolean default true,
  created_at timestamptz default now()
);

create table if not exists public.pools (
  id uuid primary key default gen_random_uuid(),
  start_date date not null,
  end_date date not null,
  created_by uuid references public.app_users(id),
  created_at timestamptz default now(),
  status text not null default 'open' check (status in ('open','candidate','closed')),
  candidate_date date null,
  candidate_set_at timestamptz null,
  constraint pools_start_before_end check (start_date <= end_date),
  -- NOTE: no duration constraint with free date slots
);

create table if not exists public.votes (
  pool_id uuid not null references public.pools(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  date date not null,
  available boolean not null,
  updated_at timestamptz default now(),
  primary key (pool_id, user_id, date)
);

create table if not exists public.details (
  pool_id uuid not null references public.pools(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  arrival_time text not null,
  games_text text null,
  pizza_text text null,
  host boolean default false,
  updated_at timestamptz default now(),
  primary key (pool_id, user_id)
);

create table if not exists public.pool_meta (
  pool_id uuid primary key references public.pools(id) on delete cascade,
  rider_user_id uuid null references public.app_users(id),
  rider_updated_at timestamptz null
);

-- RLS
alter table public.app_users enable row level security;
alter table public.pools enable row level security;
alter table public.votes enable row level security;
alter table public.details enable row level security;
alter table public.pool_meta enable row level security;

-- Permissive policies for "public" role
create policy "public_all_app_users"
  on public.app_users
  for all
  to public
  using (true)
  with check (true);

create policy "public_all_pools"
  on public.pools
  for all
  to public
  using (true)
  with check (true);

create policy "public_all_votes"
  on public.votes
  for all
  to public
  using (true)
  with check (true);

create policy "public_all_details"
  on public.details
  for all
  to public
  using (true)
  with check (true);

create policy "public_all_pool_meta"
  on public.pool_meta
  for all
  to public
  using (true)
  with check (true);
