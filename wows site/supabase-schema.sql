-- Tableau WoWS Clan Wars
-- Coller ce script dans Supabase : SQL Editor > New query > Run

create table if not exists public.wows_room_data (
  room_id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.wows_room_data enable row level security;

drop policy if exists "wows_public_read" on public.wows_room_data;
drop policy if exists "wows_public_insert" on public.wows_room_data;
drop policy if exists "wows_public_update" on public.wows_room_data;

create policy "wows_public_read"
  on public.wows_room_data
  for select
  using (true);

create policy "wows_public_insert"
  on public.wows_room_data
  for insert
  with check (true);

create policy "wows_public_update"
  on public.wows_room_data
  for update
  using (true);
