-- Idempotent runner for spa_bundles (local UI cloud sync)
-- Paste into Supabase SQL Editor

create table if not exists public.spa_bundles (
  id text primary key,
  payload jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.spa_bundles enable row level security;

drop policy if exists spa_bundles_select on public.spa_bundles;
create policy spa_bundles_select on public.spa_bundles
  for select to authenticated
  using (true);

drop policy if exists spa_bundles_upsert on public.spa_bundles;
create policy spa_bundles_upsert on public.spa_bundles
  for insert to authenticated
  with check (true);

drop policy if exists spa_bundles_update on public.spa_bundles;
create policy spa_bundles_update on public.spa_bundles
  for update to authenticated
  using (true)
  with check (true);

grant select, insert, update on public.spa_bundles to authenticated;
