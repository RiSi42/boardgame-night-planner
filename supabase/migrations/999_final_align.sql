-- Final align migration for Boardgame Night Planner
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
  candidate_set_at timestamptz null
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

create table if not exists public.pool_dates (
  pool_id uuid not null references public.pools(id) on delete cascade,
  date date not null,
  created_by uuid references public.app_users(id),
  created_at timestamptz default now(),
  primary key (pool_id, date)
);

-- Add missing columns (safe)
alter table public.pools add column if not exists candidate_set_at timestamptz null;

-- Constraints (safe check by name)
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'pools_start_before_end'
  ) then
    alter table public.pools
      add constraint pools_start_before_end check (start_date <= end_date);
  end if;
end $$;

-- NOTE: constraint on contiguous 2..5 days removed in new model (free slots).
do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'pools_duration_2_5_days'
  ) then
    alter table public.pools drop constraint pools_duration_2_5_days;
  end if;
end $$;

-- Indexes
create index if not exists idx_votes_pool_date on public.votes (pool_id, date);
create index if not exists idx_votes_user on public.votes (user_id);
create index if not exists idx_details_pool on public.details (pool_id);
create index if not exists idx_pools_start_date on public.pools (start_date);
create index if not exists idx_pools_end_date on public.pools (end_date);
create index if not exists idx_pool_dates_pool on public.pool_dates (pool_id);

-- Trigger: set candidate_set_at only on first transition to candidate
create or replace function public.set_candidate_set_at_once()
returns trigger as $$
begin
  if new.status = 'candidate' and (old.status is distinct from 'candidate') then
    if new.candidate_set_at is null then
      new.candidate_set_at := now();
    end if;
  end if;
  return new;
end;
$$ language plpgsql;

do $$
begin
  if not exists (
    select 1 from pg_trigger where tgname = 'trg_set_candidate_set_at_once'
  ) then
    create trigger trg_set_candidate_set_at_once
    before update on public.pools
    for each row execute function public.set_candidate_set_at_once();
  end if;
end $$;

-- RLS
alter table public.app_users enable row level security;
alter table public.pools enable row level security;
alter table public.votes enable row level security;
alter table public.details enable row level security;
alter table public.pool_meta enable row level security;
alter table public.pool_dates enable row level security;

-- Permissive policies for "public" role
do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'app_users' and policyname = 'public_all_app_users'
  ) then
    create policy "public_all_app_users"
      on public.app_users
      for all
      to public
      using (true)
      with check (true);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'pools' and policyname = 'public_all_pools'
  ) then
    create policy "public_all_pools"
      on public.pools
      for all
      to public
      using (true)
      with check (true);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'votes' and policyname = 'public_all_votes'
  ) then
    create policy "public_all_votes"
      on public.votes
      for all
      to public
      using (true)
      with check (true);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'details' and policyname = 'public_all_details'
  ) then
    create policy "public_all_details"
      on public.details
      for all
      to public
      using (true)
      with check (true);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'pool_meta' and policyname = 'public_all_pool_meta'
  ) then
    create policy "public_all_pool_meta"
      on public.pool_meta
      for all
      to public
      using (true)
      with check (true);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'pool_dates' and policyname = 'public_all_pool_dates'
  ) then
    create policy "public_all_pool_dates"
      on public.pool_dates
      for all
      to public
      using (true)
      with check (true);
  end if;
end $$;
