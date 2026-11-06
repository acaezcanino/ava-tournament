-- =====================================================================
-- AVA Tournament — database schema for Supabase
-- Run this ONCE in Supabase: SQL Editor -> New query -> paste -> Run
-- =====================================================================
 
-- ---------- TABLES ----------
 
-- Association members (one row per person, reused across tournaments)
create table public.players (
  id          uuid primary key default gen_random_uuid(),
  nickname    text not null unique,          -- shown on the website + used to log in
  elo         int  not null default 0,       -- current rating
  created_at  timestamptz not null default now()
);
 
-- PINs live in their OWN table so nobody can ever read them from the website
create table public.player_pins (
  player_id  uuid primary key references public.players(id) on delete cascade,
  pin_hash   text not null                   -- scrambled with bcrypt, never the real PIN
);
 
-- One row per tournament (e.g. "Torneo de Otoño 2026")
create table public.tournaments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  event_date  date,
  rounds      int  not null default 5 check (rounds between 1 and 15),
  status      text not null default 'setup'
              check (status in ('setup', 'active', 'finished')),
  created_at  timestamptz not null default now()
);
 
-- Categories inside a tournament (e.g. "Sub-650" and "650+")
create table public.sections (
  id             uuid primary key default gen_random_uuid(),
  tournament_id  uuid not null references public.tournaments(id) on delete cascade,
  name           text not null,
  min_elo        int,                        -- null = no lower limit
  max_elo        int,                        -- null = no upper limit
  unique (tournament_id, name)
);
 
-- Who plays in which section, with their rating FROZEN on registration day
create table public.entries (
  section_id  uuid not null references public.sections(id) on delete cascade,
  player_id   uuid not null references public.players(id) on delete cascade,
  start_elo   int  not null,
  primary key (section_id, player_id)
);
 
-- Rounds of a section (round 1, 2, 3...) and who got the bye
create table public.rounds (
  id             uuid primary key default gen_random_uuid(),
  section_id     uuid not null references public.sections(id) on delete cascade,
  number         int  not null check (number >= 1),
  bye_player_id  uuid references public.players(id),
  unique (section_id, number)
);
 
-- Individual games
create table public.games (
  id        uuid primary key default gen_random_uuid(),
  round_id  uuid not null references public.rounds(id) on delete cascade,
  white_id  uuid not null references public.players(id),
  black_id  uuid not null references public.players(id),
  result    text check (result in ('1-0', '0-1', '1/2')),  -- null = not played yet
  check (white_id <> black_id)
);
 
-- Rating changes after each tournament (for a player's history page)
create table public.elo_history (
  id             uuid primary key default gen_random_uuid(),
  player_id      uuid not null references public.players(id) on delete cascade,
  tournament_id  uuid not null references public.tournaments(id) on delete cascade,
  old_elo        int  not null,
  new_elo        int  not null,
  created_at     timestamptz not null default now(),
  unique (player_id, tournament_id)
);
 
-- Who is allowed to edit (just you, for now)
create table public.admins (
  user_id  uuid primary key references auth.users(id) on delete cascade
);
 
-- ---------- HELPER: is the logged-in user an admin? ----------
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
 
-- ---------- SECURITY (Row Level Security) ----------
alter table public.players      enable row level security;
alter table public.player_pins  enable row level security;
alter table public.tournaments  enable row level security;
alter table public.sections     enable row level security;
alter table public.entries      enable row level security;
alter table public.rounds       enable row level security;
alter table public.games        enable row level security;
alter table public.elo_history  enable row level security;
alter table public.admins       enable row level security;
 
-- Everyone can VIEW tournament info (pairings + standings, like a chess club wall)
create policy "public read" on public.players     for select using (true);
create policy "public read" on public.tournaments for select using (true);
create policy "public read" on public.sections    for select using (true);
create policy "public read" on public.entries     for select using (true);
create policy "public read" on public.rounds      for select using (true);
create policy "public read" on public.games       for select using (true);
 
-- Only the admin can CREATE / CHANGE / DELETE anything
create policy "admin write" on public.players     for all using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.tournaments for all using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.sections    for all using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.entries     for all using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.rounds      for all using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.games       for all using (public.is_admin()) with check (public.is_admin());
create policy "admin all"   on public.elo_history for all using (public.is_admin()) with check (public.is_admin());
create policy "admin read"  on public.admins      for select using (public.is_admin());
-- player_pins: NO policies at all -> unreadable from the website, even for the admin.
-- PINs are only touched by the two functions below.
 
-- ---------- PIN FUNCTIONS ----------
 
-- Admin sets or changes a member's PIN (4 digits)
create or replace function public.set_player_pin(p_player_id uuid, p_pin text)
returns void
language plpgsql security definer
set search_path = public, extensions
as $$
begin
  if not public.is_admin() then
    raise exception 'Only the admin can set PINs';
  end if;
  if p_pin !~ '^[0-9]{4}$' then
    raise exception 'PIN must be exactly 4 digits';
  end if;
  insert into public.player_pins (player_id, pin_hash)
  values (p_player_id, crypt(p_pin, gen_salt('bf')))
  on conflict (player_id) do update set pin_hash = excluded.pin_hash;
end;
$$;
 
-- Member logs in with nickname + PIN -> gets their profile and rating history
create or replace function public.member_login(p_nickname text, p_pin text)
returns json
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_player public.players;
begin
  select p.* into v_player
  from public.players p
  join public.player_pins pp on pp.player_id = p.id
  where lower(p.nickname) = lower(trim(p_nickname))
    and pp.pin_hash = crypt(p_pin, pp.pin_hash);
 
  if v_player.id is null then
    return null;  -- wrong nickname or PIN
  end if;
 
  return json_build_object(
    'id', v_player.id,
    'nickname', v_player.nickname,
    'elo', v_player.elo,
    'history', coalesce((
      select json_agg(json_build_object(
               'tournament', t.name, 'date', t.event_date,
               'old_elo', h.old_elo, 'new_elo', h.new_elo)
             order by h.created_at desc)
      from public.elo_history h
      join public.tournaments t on t.id = h.tournament_id
      where h.player_id = v_player.id), '[]'::json)
  );
end;
$$;
 
-- Who may call the functions
revoke execute on function public.set_player_pin(uuid, text) from public, anon;
grant  execute on function public.set_player_pin(uuid, text) to authenticated;
grant  execute on function public.member_login(text, text)  to anon, authenticated;

-- Table permissions (RLS policies above still decide what each user can do)
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
 

