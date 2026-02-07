create table if not exists public.pool_dates (
  pool_id uuid not null references public.pools(id) on delete cascade,
  date date not null,
  created_by uuid references public.app_users(id),
  created_at timestamptz default now(),
  primary key (pool_id, date)
);

create index if not exists idx_pool_dates_pool on public.pool_dates (pool_id);
