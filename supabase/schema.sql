-- =====================================================================
-- Chess Round: database schema (round-robin tournaments)
--
-- Run this entire file once in the Supabase SQL Editor. It is safe to run
-- again later (idempotent): tables use "if not exists" and functions use
-- "create or replace".
--
-- Security model:
--   * Row Level Security is ON for every table and there are NO client policies,
--     so the browser (anon / authenticated roles) can read or write nothing.
--   * All access goes through Next.js server routes that use the service role
--     key (SUPABASE_SERVICE_ROLE_KEY, server only, never NEXT_PUBLIC_).
--   * Mutations that must be atomic are SECURITY DEFINER functions with an empty
--     search_path, executable only by service_role.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Guard: refuse to run on top of the old prototype schema.
--    The old Vite prototype (legacy/vite-supabase-prototype/supabase/schema.sql)
--    used the same table names (players, entries, tournaments) with different
--    columns. "create table if not exists" would silently skip them and the
--    app would then break. So we stop here, before anything is changed.
-- ---------------------------------------------------------------------
do $$
begin
  if exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'players' and column_name = 'nickname'
     )
     or exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'tournaments'
         and column_name in ('event_date', 'rounds')
     )
     or exists (
       select 1 from information_schema.tables
       where table_schema = 'public'
         and table_name in ('sections', 'games', 'rounds', 'elo_history', 'player_pins')
     )
  then
    raise exception
      'OLD PROTOTYPE SCHEMA DETECTED: this database already contains tables from the older Vite prototype (players.nickname, sections, games, ...). Nothing was changed. Read docs/DEPLOYMENT.md, section "If you already ran the old prototype schema", then either use a fresh Supabase project (recommended) or export your data and run supabase/reset_old_prototype.sql first.';
  end if;
end
$$;

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 3 and 120),
  venue text not null default '',
  starts_at timestamptz,
  capacity int not null default 16 check (capacity between 2 and 128),
  status text not null default 'registration'
    check (status in ('registration', 'active', 'completed', 'cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text unique,                       -- null for players added by an admin
  name text not null check (length(trim(name)) between 2 and 100),
  rating int check (rating between 0 and 4000),    -- optional imported seed rating
  created_at timestamptz not null default now()
);

create table if not exists public.entries (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  seed int,
  created_at timestamptz not null default now(),
  primary key (tournament_id, player_id)
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  round_number int not null check (round_number >= 1),
  board_number int not null check (board_number >= 1),
  white_player_id uuid not null references public.players(id),
  black_player_id uuid not null references public.players(id),
  result text check (result in ('1-0', '0-1', '1/2-1/2', 'forfeit-white', 'forfeit-black')),
  pgn text,
  finished_at timestamptz,
  check (white_player_id <> black_player_id),
  unique (tournament_id, round_number, board_number)
);

-- Every official result is recorded here with the admin who entered it.
create table if not exists public.result_audit (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id),
  result text not null,
  edited_by text not null,
  created_at timestamptz not null default now()
);

-- Set when a player leaves after pairings are published. They keep their score;
-- their unfinished games are no longer played.
alter table public.entries add column if not exists left_at timestamptz;

-- Every player status change is recorded here with the admin who made it.
create table if not exists public.player_audit (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id),
  player_id uuid not null references public.players(id),
  action text not null check (action in ('left')),
  edited_by text not null,
  created_at timestamptz not null default now()
);

-- Tournament format and time control. The time control is informational: games use physical clocks.
alter table public.tournaments
  add column if not exists format text not null default 'round_robin' check (format in ('round_robin', 'swiss')),
  add column if not exists swiss_rounds int check (swiss_rounds between 1 and 127),
  add column if not exists time_type text check (time_type in ('blitz', 'rapid', 'classical')),
  add column if not exists time_minutes int check (time_minutes between 1 and 600),
  add column if not exists time_increment int not null default 0 check (time_increment between 0 and 300);

-- A Swiss bye: one per round, at most one per player, worth one point.
create table if not exists public.round_byes (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  round_number int not null check (round_number >= 1),
  player_id uuid not null references public.players(id),
  created_at timestamptz not null default now(),
  primary key (tournament_id, round_number),
  unique (tournament_id, player_id)
);

-- Every tournament-level organizer action is recorded here.
create table if not exists public.tournament_audit (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id),
  action text not null check (action in ('settings_updated', 'swiss_round_published', 'finished_early')),
  detail jsonb not null default '{}',
  edited_by text not null,
  created_at timestamptz not null default now()
);

-- Set on audit rows that replaced an earlier result.
alter table public.result_audit add column if not exists previous_result text;

-- Widens the allowed actions on databases created before these actions existed.
alter table public.tournament_audit drop constraint if exists tournament_audit_action_check;
alter table public.tournament_audit add constraint tournament_audit_action_check
  check (action in ('created', 'settings_updated', 'swiss_round_published', 'finished_early', 'discarded'));

-- ---------------------------------------------------------------------
-- 2. Indexes
-- ---------------------------------------------------------------------
create index if not exists matches_tournament_round_idx on public.matches (tournament_id, round_number);
create index if not exists matches_white_idx on public.matches (white_player_id);
create index if not exists matches_black_idx on public.matches (black_player_id);
create index if not exists entries_player_idx on public.entries (player_id);
create index if not exists tournaments_status_idx on public.tournaments (status);
create index if not exists result_audit_match_idx on public.result_audit (match_id);

-- ---------------------------------------------------------------------
-- 3. Row Level Security: enabled everywhere, no client policies.
-- ---------------------------------------------------------------------
alter table public.tournaments enable row level security;
alter table public.players enable row level security;
alter table public.entries enable row level security;
alter table public.matches enable row level security;
alter table public.result_audit enable row level security;
alter table public.player_audit enable row level security;
alter table public.round_byes enable row level security;
alter table public.tournament_audit enable row level security;

-- Belt and braces: Supabase grants table privileges to anon/authenticated by
-- default. RLS already blocks them; revoking makes the intent explicit.
revoke all on public.tournaments, public.players, public.entries, public.matches, public.result_audit, public.player_audit, public.round_byes, public.tournament_audit
  from anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Functions (SECURITY DEFINER, empty search_path, service_role only).
--    Custom error codes let the API map errors to HTTP statuses:
--      AV404 = not found, AV409 = conflict (closed, full, already done).
-- ---------------------------------------------------------------------

-- Add a player to a tournament while registration is open (capacity enforced under a row lock).
create or replace function public.register_existing_player(p_tournament uuid, p_player uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_status text;
  max_players int;
  participants int;
begin
  select status, capacity into current_status, max_players
    from public.tournaments where id = p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode = 'AV404'; end if;
  if current_status <> 'registration' then
    raise exception 'Registration is closed' using errcode = 'AV409';
  end if;
  if not exists (select 1 from public.players where id = p_player) then
    raise exception 'Player not found' using errcode = 'AV404';
  end if;
  -- Already registered: nothing to do (idempotent).
  if exists (select 1 from public.entries where tournament_id = p_tournament and player_id = p_player) then
    return;
  end if;
  select count(*) into participants from public.entries where tournament_id = p_tournament;
  if participants >= max_players then
    raise exception 'Tournament is full' using errcode = 'AV409';
  end if;
  insert into public.entries (tournament_id, player_id) values (p_tournament, p_player);
end;
$$;

-- Remove a player from a tournament while registration is still open.
-- Players without a Clerk account who are left with no entries are deleted too,
-- so admin typos do not leave orphan rows.
create or replace function public.unregister_player(p_tournament uuid, p_player uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_status text;
begin
  select status into current_status from public.tournaments where id = p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode = 'AV404'; end if;
  if current_status <> 'registration' then
    raise exception 'Players can only be removed while registration is open' using errcode = 'AV409';
  end if;
  delete from public.entries where tournament_id = p_tournament and player_id = p_player;
  if not found then raise exception 'Player is not registered in this tournament' using errcode = 'AV404'; end if;
  delete from public.players p
    where p.id = p_player
      and p.clerk_user_id is null
      and not exists (select 1 from public.entries e where e.player_id = p.id)
      and not exists (select 1 from public.matches m where m.white_player_id = p.id or m.black_player_id = p.id);
end;
$$;

-- Store a full round-robin schedule atomically and lock registration.
create or replace function public.publish_round_robin(p_tournament uuid, p_schedule jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_status text;
  current_format text;
  n int;
  expected int;
  max_round int;
  r record;
  seen text[] := '{}';
  key_pair text;
begin
  select status, format into current_status, current_format
    from public.tournaments where id = p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode = 'AV404'; end if;
  if current_format <> 'round_robin' then
    raise exception 'This tournament is not a round robin' using errcode = 'AV409';
  end if;
  if current_status <> 'registration' then
    raise exception 'Pairings already locked' using errcode = 'AV409';
  end if;
  select count(*) into n from public.entries where tournament_id = p_tournament;
  if n < 2 or n > 128 then raise exception 'Require 2-128 players'; end if;
  expected := n * (n - 1) / 2;
  max_round := case when mod(n, 2) = 0 then n - 1 else n end;
  if jsonb_typeof(p_schedule) <> 'array' or jsonb_array_length(p_schedule) <> expected then
    raise exception 'Incorrect number of matches';
  end if;
  for r in
    select x.* from jsonb_to_recordset(p_schedule) as x(round int, board int, white_id uuid, black_id uuid)
  loop
    if r.round not between 1 and max_round or r.board not between 1 and floor(n::numeric / 2)::int then
      raise exception 'Invalid round or board';
    end if;
    if r.white_id = r.black_id then raise exception 'Self-pairing'; end if;
    if not exists (select 1 from public.entries where tournament_id = p_tournament and player_id = r.white_id)
       or not exists (select 1 from public.entries where tournament_id = p_tournament and player_id = r.black_id) then
      raise exception 'Non-participant in bracket';
    end if;
    -- Every unordered pair may appear exactly once.
    key_pair := least(r.white_id::text, r.black_id::text) || ':' || greatest(r.white_id::text, r.black_id::text);
    if key_pair = any(seen) then raise exception 'Repeated pairing'; end if;
    seen := array_append(seen, key_pair);
    insert into public.matches (tournament_id, round_number, board_number, white_player_id, black_player_id)
      values (p_tournament, r.round, r.board, r.white_id, r.black_id);
  end loop;
  -- No player may appear twice in the same round.
  if exists (
    select 1 from (
      select round_number, player_id, count(*) as cnt from (
        select round_number, white_player_id as player_id from public.matches where tournament_id = p_tournament
        union all
        select round_number, black_player_id from public.matches where tournament_id = p_tournament
      ) both_colors
      group by round_number, player_id having count(*) > 1
    ) bad
  ) then
    raise exception 'Duplicate player within round';
  end if;
  update public.tournaments set status = 'active' where id = p_tournament;
end;
$$;

-- The highest round published so far, counting rounds that hold only a bye.
create or replace function public.latest_round(p_tournament uuid)
returns int language sql stable security definer set search_path = '' as $$
  select greatest(
    coalesce((select max(round_number) from public.matches where tournament_id = p_tournament), 0),
    coalesce((select max(round_number) from public.round_byes where tournament_id = p_tournament), 0)
  );
$$;

-- True while a game that will still be played has no result.
create or replace function public.has_open_game(p_tournament uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.matches m
    where m.tournament_id = p_tournament
      and m.result is null
      and not exists (
        select 1 from public.entries e
        where e.tournament_id = p_tournament
          and e.player_id in (m.white_player_id, m.black_player_id)
          and e.left_at is not null
      )
  );
$$;

-- Complete an active event once no playable game is left. Unfinished games
-- involving a player who left do not count, because they will not be played.
create or replace function public.complete_if_finished(p_tournament uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_format text;
  total_rounds int;
begin
  select format, swiss_rounds into current_format, total_rounds
    from public.tournaments where id = p_tournament;
  -- A Swiss still has rounds to come unless too few players remain to pair one.
  if current_format = 'swiss'
     and public.latest_round(p_tournament) < total_rounds
     and (select count(*) from public.entries where tournament_id = p_tournament and left_at is null) >= 2
  then
    return;
  end if;
  if not exists (
    select 1 from public.matches m
    where m.tournament_id = p_tournament
      and m.result is null
      and not exists (
        select 1 from public.entries e
        where e.tournament_id = p_tournament
          and e.player_id in (m.white_player_id, m.black_player_id)
          and e.left_at is not null
      )
  ) then
    update public.tournaments set status = 'completed' where id = p_tournament and status = 'active';
  end if;
end;
$$;

-- Record an official result once, write the audit row, and complete the event when all games are done.
-- The tournament row lock keeps this from racing with mark_player_left.
create or replace function public.finalize_match(p_match uuid, p_result text, p_pgn text, p_editor text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  tid uuid;
  white_id uuid;
  black_id uuid;
begin
  if p_result not in ('1-0', '0-1', '1/2-1/2', 'forfeit-white', 'forfeit-black') then
    raise exception 'Invalid result';
  end if;
  if p_editor is null or length(p_editor) < 3 then raise exception 'Invalid admin'; end if;
  select tournament_id, white_player_id, black_player_id into tid, white_id, black_id
    from public.matches where id = p_match;
  if not found then
    raise exception 'Match not found' using errcode = 'AV404';
  end if;
  perform 1 from public.tournaments where id = tid for update;
  if exists (
    select 1 from public.entries
    where tournament_id = tid and player_id in (white_id, black_id) and left_at is not null
  ) then
    raise exception 'This game was dropped because a player left the tournament' using errcode = 'AV409';
  end if;
  update public.matches set result = p_result, pgn = p_pgn, finished_at = now()
    where id = p_match and result is null;
  if not found then
    raise exception 'This match is already finalized' using errcode = 'AV409';
  end if;
  insert into public.result_audit (match_id, result, edited_by) values (p_match, p_result, p_editor);
  perform public.complete_if_finished(tid);
end;
$$;

-- Mark a player as having left a tournament in progress. Finished games and points
-- are untouched, nobody is re-paired, and the change is audited.
create or replace function public.mark_player_left(p_tournament uuid, p_player uuid, p_editor text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_status text;
begin
  if p_editor is null or length(p_editor) < 3 then raise exception 'Invalid admin'; end if;
  select status into current_status from public.tournaments where id = p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode = 'AV404'; end if;
  if current_status <> 'active' then
    raise exception 'Only players in a tournament in progress can be marked as left' using errcode = 'AV409';
  end if;
  if not exists (select 1 from public.entries where tournament_id = p_tournament and player_id = p_player) then
    raise exception 'Player is not registered in this tournament' using errcode = 'AV404';
  end if;
  update public.entries set left_at = now()
    where tournament_id = p_tournament and player_id = p_player and left_at is null;
  if not found then
    raise exception 'This player is already marked as left' using errcode = 'AV409';
  end if;
  insert into public.player_audit (tournament_id, player_id, action, edited_by)
    values (p_tournament, p_player, 'left', p_editor);
  perform public.complete_if_finished(p_tournament);
end;
$$;

-- Choose the format and time control while registration is open.
create or replace function public.update_tournament_settings(
  p_tournament uuid, p_format text, p_swiss_rounds int, p_time_type text, p_time_minutes int, p_time_increment int, p_editor text
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_status text;
begin
  if p_editor is null or length(p_editor) < 3 then raise exception 'Invalid admin'; end if;
  if p_format = 'swiss' and p_swiss_rounds is null then raise exception 'Choose the number of Swiss rounds'; end if;
  if (p_time_type is null) <> (p_time_minutes is null) then
    raise exception 'Choose both the time type and the minutes, or neither';
  end if;
  select status into current_status from public.tournaments where id = p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode = 'AV404'; end if;
  if current_status <> 'registration' then
    raise exception 'Settings are locked once pairings are published' using errcode = 'AV409';
  end if;
  update public.tournaments
    set format = p_format,
        swiss_rounds = case when p_format = 'swiss' then p_swiss_rounds end,
        time_type = p_time_type,
        time_minutes = p_time_minutes,
        time_increment = p_time_increment
    where id = p_tournament;
  insert into public.tournament_audit (tournament_id, action, detail, edited_by)
    values (p_tournament, 'settings_updated',
      jsonb_build_object('format', p_format, 'swiss_rounds', p_swiss_rounds, 'time_type', p_time_type,
                         'time_minutes', p_time_minutes, 'time_increment', p_time_increment),
      p_editor);
end;
$$;

-- Store one Swiss round atomically. The database re-checks every pairing rule.
create or replace function public.publish_swiss_round(p_tournament uuid, p_pairings jsonb, p_bye uuid, p_editor text)
returns int language plpgsql security definer set search_path = '' as $$
declare
  current_status text;
  current_format text;
  total_rounds int;
  next_round int;
  active_count int;
  r record;
  seen uuid[] := '{}';
  board int := 0;
begin
  if p_editor is null or length(p_editor) < 3 then raise exception 'Invalid admin'; end if;
  select status, format, swiss_rounds into current_status, current_format, total_rounds
    from public.tournaments where id = p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode = 'AV404'; end if;
  if current_format <> 'swiss' then
    raise exception 'This tournament is not a Swiss' using errcode = 'AV409';
  end if;
  if current_status not in ('registration', 'active') then
    raise exception 'This tournament is closed' using errcode = 'AV409';
  end if;
  if public.has_open_game(p_tournament) then
    raise exception 'Finish every game in the current round first' using errcode = 'AV409';
  end if;
  next_round := public.latest_round(p_tournament) + 1;
  if next_round > total_rounds then
    raise exception 'All rounds have been published' using errcode = 'AV409';
  end if;
  if next_round = 1 and total_rounds > greatest(1, (select count(*) from public.entries where tournament_id = p_tournament) - 1) then
    raise exception 'Too many Swiss rounds for this number of players';
  end if;
  select count(*) into active_count from public.entries where tournament_id = p_tournament and left_at is null;
  if active_count < 2 then raise exception 'At least 2 active players are required'; end if;

  for r in select x.* from jsonb_to_recordset(p_pairings) as x(white_id uuid, black_id uuid) loop
    if r.white_id is null or r.black_id is null or r.white_id = r.black_id then raise exception 'Invalid pairing'; end if;
    if r.white_id = any(seen) or r.black_id = any(seen) then raise exception 'Player paired twice in one round'; end if;
    if (select count(*) from public.entries
        where tournament_id = p_tournament and left_at is null and player_id in (r.white_id, r.black_id)) <> 2 then
      raise exception 'Only active participants can be paired';
    end if;
    if exists (
      select 1 from public.matches m
      where m.tournament_id = p_tournament
        and ((m.white_player_id = r.white_id and m.black_player_id = r.black_id)
          or (m.white_player_id = r.black_id and m.black_player_id = r.white_id))
    ) then
      raise exception 'Repeated pairing';
    end if;
    seen := seen || r.white_id || r.black_id;
    board := board + 1;
    insert into public.matches (tournament_id, round_number, board_number, white_player_id, black_player_id)
      values (p_tournament, next_round, board, r.white_id, r.black_id);
  end loop;

  if mod(active_count, 2) = 1 then
    if p_bye is null or p_bye = any(seen)
       or not exists (select 1 from public.entries where tournament_id = p_tournament and player_id = p_bye and left_at is null) then
      raise exception 'An odd field needs one active player on a bye';
    end if;
    if exists (select 1 from public.round_byes where tournament_id = p_tournament and player_id = p_bye) then
      raise exception 'This player has already had a bye';
    end if;
    insert into public.round_byes (tournament_id, round_number, player_id) values (p_tournament, next_round, p_bye);
    seen := seen || p_bye;
  elsif p_bye is not null then
    raise exception 'An even field cannot have a bye';
  end if;

  if cardinality(seen) <> active_count then raise exception 'Every active player must be paired'; end if;

  update public.tournaments set status = 'active' where id = p_tournament and status = 'registration';
  insert into public.tournament_audit (tournament_id, action, detail, edited_by)
    values (p_tournament, 'swiss_round_published', jsonb_build_object('round', next_round), p_editor);
  return next_round;
end;
$$;

-- End a Swiss before its planned last round, once no game is still open.
create or replace function public.finish_swiss(p_tournament uuid, p_editor text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_status text;
  current_format text;
begin
  if p_editor is null or length(p_editor) < 3 then raise exception 'Invalid admin'; end if;
  select status, format into current_status, current_format
    from public.tournaments where id = p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode = 'AV404'; end if;
  if current_format <> 'swiss' or current_status <> 'active' then
    raise exception 'Only a Swiss in progress can be finished early' using errcode = 'AV409';
  end if;
  if public.has_open_game(p_tournament) then
    raise exception 'Finish every game in the current round first' using errcode = 'AV409';
  end if;
  update public.tournaments set status = 'completed' where id = p_tournament;
  insert into public.tournament_audit (tournament_id, action, detail, edited_by)
    values (p_tournament, 'finished_early', jsonb_build_object('round', public.latest_round(p_tournament)), p_editor);
end;
$$;

-- Create a tournament with its settings and players in one step.
create or replace function public.create_tournament(
  p_name text, p_venue text, p_format text, p_swiss_rounds int,
  p_time_type text, p_time_minutes int, p_time_increment int, p_names jsonb, p_editor text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
  new_player uuid;
  player_name text;
  total int;
begin
  if p_editor is null or length(p_editor) < 3 then raise exception 'Invalid admin'; end if;
  perform pg_advisory_xact_lock(hashtext('ava_create_tournament'));
  if exists (select 1 from public.tournaments where status in ('registration', 'active')) then
    raise exception 'Finish or discard the current tournament first' using errcode = 'AV409';
  end if;
  if jsonb_typeof(p_names) <> 'array' then raise exception 'Invalid player list'; end if;
  total := jsonb_array_length(p_names);
  if total < 2 or total > 128 then raise exception 'Require 2-128 players'; end if;
  if p_format = 'swiss' and (p_swiss_rounds is null or p_swiss_rounds > total - 1) then
    raise exception 'Too many Swiss rounds for this number of players';
  end if;
  if (p_time_type is null) <> (p_time_minutes is null) then
    raise exception 'Choose both the time type and the minutes, or neither';
  end if;

  insert into public.tournaments (name, venue, capacity, status, format, swiss_rounds, time_type, time_minutes, time_increment)
    values (p_name, coalesce(p_venue, ''), 128, 'registration', p_format,
            case when p_format = 'swiss' then p_swiss_rounds end, p_time_type, p_time_minutes, p_time_increment)
    returning id into new_id;

  -- clock_timestamp keeps the typed order, which seeds the pairings.
  for player_name in
    select x.value from jsonb_array_elements_text(p_names) with ordinality as x(value, position) order by x.position
  loop
    insert into public.players (name) values (player_name) returning id into new_player;
    insert into public.entries (tournament_id, player_id, created_at) values (new_id, new_player, clock_timestamp());
  end loop;

  insert into public.tournament_audit (tournament_id, action, detail, edited_by)
    values (new_id, 'created', jsonb_build_object('players', total, 'format', p_format), p_editor);
  return new_id;
end;
$$;

-- Discard a tournament before any result is entered. The row is kept for the audit history.
create or replace function public.discard_tournament(p_tournament uuid, p_editor text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_status text;
begin
  if p_editor is null or length(p_editor) < 3 then raise exception 'Invalid admin'; end if;
  select status into current_status from public.tournaments where id = p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode = 'AV404'; end if;
  if current_status not in ('registration', 'active')
     or exists (select 1 from public.matches where tournament_id = p_tournament and result is not null)
  then
    raise exception 'Only a tournament without results can be discarded' using errcode = 'AV409';
  end if;
  update public.tournaments set status = 'cancelled' where id = p_tournament;
  insert into public.tournament_audit (tournament_id, action, edited_by)
    values (p_tournament, 'discarded', p_editor);
end;
$$;

-- Replace a saved result. Pairings never change, and the old result stays in the audit log.
create or replace function public.correct_match(p_match uuid, p_result text, p_editor text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  tid uuid;
  old_result text;
  current_status text;
begin
  if p_result not in ('1-0', '0-1', '1/2-1/2', 'forfeit-white', 'forfeit-black') then
    raise exception 'Invalid result';
  end if;
  if p_editor is null or length(p_editor) < 3 then raise exception 'Invalid admin'; end if;
  select tournament_id into tid from public.matches where id = p_match;
  if not found then raise exception 'Match not found' using errcode = 'AV404'; end if;
  select status into current_status from public.tournaments where id = tid for update;
  if current_status not in ('active', 'completed') then
    raise exception 'Results in this tournament cannot be corrected' using errcode = 'AV409';
  end if;
  select result into old_result from public.matches where id = p_match;
  if old_result is null then
    raise exception 'This game has no result to correct' using errcode = 'AV409';
  end if;
  if old_result = p_result then
    raise exception 'That is already the result' using errcode = 'AV409';
  end if;
  update public.matches set result = p_result where id = p_match;
  insert into public.result_audit (match_id, result, edited_by, previous_result)
    values (p_match, p_result, p_editor, old_result);
end;
$$;

-- Only the server (service_role) may call these functions.
revoke all on function public.correct_match(uuid, text, text) from public, anon, authenticated;
grant execute on function public.correct_match(uuid, text, text) to service_role;
revoke all on function public.create_tournament(text, text, text, int, text, int, int, jsonb, text) from public, anon, authenticated;
revoke all on function public.discard_tournament(uuid, text) from public, anon, authenticated;
grant execute on function public.create_tournament(text, text, text, int, text, int, int, jsonb, text) to service_role;
grant execute on function public.discard_tournament(uuid, text) to service_role;
revoke all on function public.latest_round(uuid) from public, anon, authenticated;
revoke all on function public.has_open_game(uuid) from public, anon, authenticated;
revoke all on function public.update_tournament_settings(uuid, text, int, text, int, int, text) from public, anon, authenticated;
revoke all on function public.publish_swiss_round(uuid, jsonb, uuid, text) from public, anon, authenticated;
revoke all on function public.finish_swiss(uuid, text) from public, anon, authenticated;
grant execute on function public.latest_round(uuid) to service_role;
grant execute on function public.has_open_game(uuid) to service_role;
grant execute on function public.update_tournament_settings(uuid, text, int, text, int, int, text) to service_role;
grant execute on function public.publish_swiss_round(uuid, jsonb, uuid, text) to service_role;
grant execute on function public.finish_swiss(uuid, text) to service_role;
revoke all on function public.complete_if_finished(uuid) from public, anon, authenticated;
revoke all on function public.mark_player_left(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.complete_if_finished(uuid) to service_role;
grant execute on function public.mark_player_left(uuid, uuid, text) to service_role;
revoke all on function public.register_existing_player(uuid, uuid) from public, anon, authenticated;
revoke all on function public.unregister_player(uuid, uuid) from public, anon, authenticated;
revoke all on function public.publish_round_robin(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.finalize_match(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.register_existing_player(uuid, uuid) to service_role;
grant execute on function public.unregister_player(uuid, uuid) to service_role;
grant execute on function public.publish_round_robin(uuid, jsonb) to service_role;
grant execute on function public.finalize_match(uuid, text, text, text) to service_role;
