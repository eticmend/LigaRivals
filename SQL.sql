create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  tag text not null,
  captain_id uuid not null references public.profiles(id) on delete cascade,
  invite_code text unique not null default substr(md5(random()::text), 1, 6),
  created_at timestamptz default now()
);

create table if not exists public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member', -- captain | member
  joined_at timestamptz default now(),
  primary key (team_id, user_id)
);

create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  mode text not null default '2v2 Wingman',
  max_teams int not null default 8,
  organizer_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'open', -- open | started | finished
  created_at timestamptz default now()
);

create table if not exists public.tournament_registrations (
  id bigserial primary key,
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  registered_at timestamptz default now(),
  unique (tournament_id, team_id)
);

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.tournaments enable row level security;
alter table public.tournament_registrations enable row level security;

create policy "teams_read" on public.teams for select using (true);
create policy "teams_insert_auth" on public.teams for insert with check (auth.uid() = captain_id);

create policy "members_read" on public.team_members for select using (true);
create policy "members_insert_self" on public.team_members for insert with check (auth.uid() = user_id);

create policy "tournaments_read" on public.tournaments for select using (true);
create policy "tournaments_insert_auth" on public.tournaments for insert with check (auth.uid() = organizer_id);
create policy "tournaments_update_org" on public.tournaments for update using (auth.uid() = organizer_id);

create policy "regs_read" on public.tournament_registrations for select using (true);
create policy "regs_insert_cap" on public.tournament_registrations for insert with check (
  exists (select 1 from public.teams t where t.id = team_id and t.captain_id = auth.uid())
);
