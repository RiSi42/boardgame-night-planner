alter table public.pools
  add column if not exists candidate_set_at timestamptz null;
