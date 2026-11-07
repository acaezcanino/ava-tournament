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

-- Additive upgrade for an existing compatible round-robin schema.
-- The old-prototype guard above must pass before these statements run.
alter table public.tournaments add column if not exists settings jsonb not null default '{}';
alter table public.matches add column if not exists pool_number int not null default 1 check (pool_number between 1 and 64);
alter table public.matches add column if not exists started_at timestamptz;
alter table public.entries add column if not exists player_snapshot jsonb not null default '{}';
update public.entries e set player_snapshot=jsonb_build_object('name',p.name,'rating',p.rating)
  from public.players p where e.player_id=p.id and e.player_snapshot='{}'::jsonb;
alter table public.tournaments add column if not exists cancel_reason text;
-- One open event at a time, including simultaneous create requests.
create unique index if not exists tournaments_one_open_event on public.tournaments ((1)) where status in ('registration','active');

create table if not exists public.event_audit (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  action text not null check(action in ('player_updated','cancelled')),
  description text not null,
  details jsonb not null default '{}',
  edited_by text not null,
  created_at timestamptz not null default now()
);
alter table public.event_audit enable row level security;
revoke all on public.event_audit from public,anon,authenticated;
create index if not exists event_audit_tournament_idx on public.event_audit(tournament_id,created_at);
alter table public.event_audit drop constraint if exists event_audit_action_check;
alter table public.event_audit add constraint event_audit_action_check check(action in ('player_updated','cancelled','round_started','round_start_undone'));

create or replace function public.update_event_player(p_tournament uuid,p_player uuid,p_name text,p_rating int,p_editor text)
returns void language plpgsql security definer set search_path='' as $$
declare current_status text; previous jsonb;
begin
  select status into current_status from public.tournaments where id=p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode='AV404'; end if;
  if current_status<>'registration' then raise exception 'The roster is locked after publication or cancellation' using errcode='AV409'; end if;
  if p_name is null or length(trim(p_name)) not between 2 and 100 or (p_rating is not null and p_rating not between 0 and 4000) then raise exception 'Invalid player name or rating'; end if;
  if p_editor is null or length(p_editor)<3 then raise exception 'Invalid admin'; end if;
  select player_snapshot into previous from public.entries where tournament_id=p_tournament and player_id=p_player for update;
  if not found then raise exception 'Player is not registered in this event' using errcode='AV404'; end if;
  update public.entries set player_snapshot=jsonb_build_object('name',trim(p_name),'rating',p_rating) where tournament_id=p_tournament and player_id=p_player;
  insert into public.event_audit(tournament_id,action,description,details,edited_by)
    values(p_tournament,'player_updated',format('Updated participant %s to %s.',previous->>'name',trim(p_name)),jsonb_build_object('player_id',p_player,'old',previous,'new',jsonb_build_object('name',trim(p_name),'rating',p_rating)),p_editor);
end;
$$;
create or replace function public.cancel_tournament(p_tournament uuid,p_reason text,p_editor text,p_expected_status text)
returns void language plpgsql security definer set search_path='' as $$
declare current_status text;
begin
  select status into current_status from public.tournaments where id=p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode='AV404'; end if;
  if current_status not in ('registration','active') then raise exception 'Only an open event can be cancelled' using errcode='AV409'; end if;
  if current_status is distinct from p_expected_status then raise exception 'Event state changed. Refresh and review the cancellation again' using errcode='AV409'; end if;
  if p_reason is null or length(trim(p_reason)) not between 5 and 500 then raise exception 'Explain cancellation in 5-500 characters'; end if;
  if p_editor is null or length(p_editor)<3 then raise exception 'Invalid admin'; end if;
  update public.tournaments set status='cancelled',cancel_reason=trim(p_reason) where id=p_tournament;
  insert into public.event_audit(tournament_id,action,description,details,edited_by)
    values(p_tournament,'cancelled','Event cancelled: '||trim(p_reason),jsonb_build_object('previous_status',current_status,'reason',trim(p_reason)),p_editor);
end;
$$;
revoke all on function public.update_event_player(uuid,uuid,text,int,text) from public,anon,authenticated;
revoke all on function public.cancel_tournament(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.update_event_player(uuid,uuid,text,int,text) to service_role;
grant execute on function public.cancel_tournament(uuid,text,text,text) to service_role;

-- Organizers start a whole round at once: every open, unstarted game in it (all pools) gets a
-- start time. Display only: results, revisions and pairings are never touched.
create or replace function public.start_round(p_tournament uuid,p_round int,p_editor text)
returns void language plpgsql security definer set search_path='' as $$
declare current_status text; total int; opened int;
begin
  select status into current_status from public.tournaments where id=p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode='AV404'; end if;
  if current_status<>'active' then raise exception 'Rounds can only be started in an active event' using errcode='AV409'; end if;
  if p_editor is null or length(p_editor)<3 then raise exception 'Invalid admin'; end if;
  select count(*) into total from public.matches where tournament_id=p_tournament and round_number=p_round;
  if total=0 then raise exception 'Round not found' using errcode='AV404'; end if;
  if exists(select 1 from public.matches where tournament_id=p_tournament and round_number<p_round and result is null and started_at is null) then
    raise exception 'Start the earlier round first' using errcode='AV409';
  end if;
  update public.matches set started_at=now()
    where tournament_id=p_tournament and round_number=p_round and result is null and started_at is null;
  get diagnostics opened = row_count;
  if opened=0 then raise exception 'Round % is already started', p_round using errcode='AV409'; end if;
  insert into public.event_audit(tournament_id,action,description,details,edited_by)
    values(p_tournament,'round_started',format('Round %s started.',p_round),jsonb_build_object('round',p_round,'games_started',opened),p_editor);
end;
$$;
revoke all on function public.start_round(uuid,int,text) from public,anon,authenticated;
grant execute on function public.start_round(uuid,int,text) to service_role;

-- Undo a mistaken round start. Only the latest started round can be undone, and only games
-- without a result change, so official results and the audit of them are never touched.
create or replace function public.undo_round_start(p_tournament uuid,p_round int,p_editor text)
returns void language plpgsql security definer set search_path='' as $$
declare current_status text; opened int;
begin
  select status into current_status from public.tournaments where id=p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode='AV404'; end if;
  if current_status<>'active' then raise exception 'Rounds can only be changed in an active event' using errcode='AV409'; end if;
  if p_editor is null or length(p_editor)<3 then raise exception 'Invalid admin'; end if;
  if exists(select 1 from public.matches where tournament_id=p_tournament and round_number>p_round and started_at is not null) then
    raise exception 'A later round has already started' using errcode='AV409';
  end if;
  update public.matches set started_at=null
    where tournament_id=p_tournament and round_number=p_round and result is null and started_at is not null;
  get diagnostics opened = row_count;
  if opened=0 then raise exception 'Round % has no games in progress', p_round using errcode='AV409'; end if;
  insert into public.event_audit(tournament_id,action,description,details,edited_by)
    values(p_tournament,'round_start_undone',format('Start of round %s undone.',p_round),jsonb_build_object('round',p_round,'games',opened),p_editor);
end;
$$;
revoke all on function public.undo_round_start(uuid,int,text) from public,anon,authenticated;
grant execute on function public.undo_round_start(uuid,int,text) to service_role;

-- Settings and roster changes take the same event lock as schedule publication.
create or replace function public.update_tournament_settings(p_tournament uuid, p_name text, p_venue text, p_settings jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare current_status text; participants int; cap int; pools int;
begin
  select status into current_status from public.tournaments where id=p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode='AV404'; end if;
  if current_status <> 'registration' then raise exception 'Settings are locked after publication' using errcode='AV409'; end if;
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then raise exception 'Invalid settings'; end if;
  cap := (p_settings->>'capacity')::int;
  pools := (p_settings->>'poolCount')::int;
  if cap is null or cap not between 2 and 128 or pools is null or pools not between 1 and 64 or pools*2>cap then
    raise exception 'Invalid capacity or pool count';
  end if;
  if (p_settings->>'minutes') is null or (p_settings->>'minutes')::int not between 1 and 240
    or (p_settings->>'increment') is null or (p_settings->>'increment')::int not between 0 and 120
    or coalesce(length(p_settings->>'rules'),0)>2000 then raise exception 'Invalid event rules'; end if;
  if jsonb_typeof(p_settings->'playerPools') is distinct from 'object' then raise exception 'Invalid pool assignments'; end if;
  if exists(select 1 from jsonb_each_text(p_settings->'playerPools') a where a.value::int not between 1 and pools) then
    raise exception 'Nonexistent pool'; end if;
  select count(*) into participants from public.entries where tournament_id=p_tournament;
  if participants>cap then raise exception 'Capacity is below the registered player count' using errcode='AV409'; end if;
  if p_name is null or length(trim(p_name)) not between 3 and 120 or p_venue is null or length(p_venue)>160 then raise exception 'Invalid event details'; end if;
  update public.tournaments set name=trim(p_name),venue=p_venue,capacity=cap,settings=p_settings where id=p_tournament;
end;
$$;
revoke all on function public.update_tournament_settings(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.update_tournament_settings(uuid,text,text,jsonb) to service_role;

-- Every official result is recorded here with the admin who entered it.
create table if not exists public.result_audit (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id),
  result text not null,
  edited_by text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. Indexes
-- ---------------------------------------------------------------------
create index if not exists matches_tournament_round_idx on public.matches (tournament_id, round_number);
create index if not exists matches_white_idx on public.matches (white_player_id);
create index if not exists matches_black_idx on public.matches (black_player_id);
create index if not exists entries_player_idx on public.entries (player_id);
create index if not exists tournaments_status_idx on public.tournaments (status);
create index if not exists result_audit_match_idx on public.result_audit (match_id);

-- Additive audit/correction metadata; historical finalized matches begin at revision 1.
alter table public.matches add column if not exists revision int not null default 0;
update public.matches set revision=1 where result is not null and revision=0;
alter table public.result_audit add column if not exists old_result text;
alter table public.result_audit add column if not exists old_pgn text;
alter table public.result_audit add column if not exists pgn text;
alter table public.result_audit add column if not exists reason text not null default 'Initial result';
alter table public.result_audit add column if not exists revision int not null default 1;

-- ---------------------------------------------------------------------
-- 3. Row Level Security: enabled everywhere, no client policies.
-- ---------------------------------------------------------------------
alter table public.tournaments enable row level security;
alter table public.players enable row level security;
alter table public.entries enable row level security;
alter table public.matches enable row level security;
alter table public.result_audit enable row level security;

-- Belt and braces: Supabase grants table privileges to anon/authenticated by
-- default. RLS already blocks them; revoking makes the intent explicit.
revoke all on public.tournaments, public.players, public.entries, public.matches, public.result_audit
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
  insert into public.entries (tournament_id, player_id,player_snapshot)
    select p_tournament,p_player,jsonb_build_object('name',name,'rating',rating) from public.players where id=p_player;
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
  current_status text; current_settings jsonb; roster uuid[]; membership jsonb := '{}';
  sizes int[]; pool_count int; pool_size int; player_pool int; n int; i int;
  expected int := 0; pool_rounds int; r record; seen text[] := '{}'; key_pair text;
begin
  select status,
    jsonb_build_object('capacity',capacity,'poolCount',1,'minutes',10,'increment',5,'rules','','playerPools','{}'::jsonb)
      || settings || jsonb_build_object('capacity',capacity)
    into current_status,current_settings from public.tournaments where id=p_tournament for update;
  if not found then raise exception 'Tournament not found' using errcode='AV404'; end if;
  if current_status <> 'registration' then raise exception 'Pairings already locked' using errcode='AV409'; end if;
  if jsonb_typeof(p_schedule) is distinct from 'object'
     or p_schedule->'settings' is distinct from current_settings then
    raise exception 'Settings changed; refresh and generate again' using errcode='AV409';
  end if;
  select array_agg(player_id order by created_at,player_id) into roster from public.entries where tournament_id=p_tournament;
  n := coalesce(array_length(roster,1),0);
  pool_count := (current_settings->>'poolCount')::int;
  if n not between 2 and 128 or n>(current_settings->>'capacity')::int or pool_count not between 1 and 64 then
    raise exception 'Invalid roster or pool count';
  end if;
  sizes := array_fill(0,array[pool_count]);
  for i in 1..n loop
    player_pool := coalesce((current_settings->'playerPools'->>(roster[i]::text))::int,mod(i-1,pool_count)+1);
    if player_pool not between 1 and pool_count then raise exception 'Invalid assignment'; end if;
    membership := jsonb_set(membership,array[roster[i]::text],to_jsonb(player_pool));
    sizes[player_pool] := sizes[player_pool]+1;
  end loop;
  foreach pool_size in array sizes loop
    if pool_size<2 then raise exception 'Every pool needs at least two players'; end if;
    expected := expected+pool_size*(pool_size-1)/2;
  end loop;
  if jsonb_typeof(p_schedule->'matches') is distinct from 'array' then raise exception 'Invalid match list'; end if;
  if jsonb_array_length(p_schedule->'matches')<>expected then raise exception 'Incorrect number of matches'; end if;
  for r in select * from jsonb_to_recordset(p_schedule->'matches')
    as x(round int,board int,white_id uuid,black_id uuid,pool int)
  loop
    if r.pool is null or r.pool not between 1 and pool_count
      or r.white_id is null or r.black_id is null or r.white_id=r.black_id then raise exception 'Invalid pairing'; end if;
    if (membership->>(r.white_id::text))::int is distinct from r.pool
      or (membership->>(r.black_id::text))::int is distinct from r.pool then
      raise exception 'Players must belong to the same assigned pool';
    end if;
    pool_rounds := case when mod(sizes[r.pool],2)=0 then sizes[r.pool]-1 else sizes[r.pool] end;
    if r.round is null or r.round not between 1 and pool_rounds or r.board is null or r.board not between 1 and n/2 then
      raise exception 'Invalid round or board';
    end if;
    key_pair := least(r.white_id::text,r.black_id::text)||':'||greatest(r.white_id::text,r.black_id::text);
    if key_pair=any(seen) then raise exception 'Repeated pairing'; end if;
    seen := array_append(seen,key_pair);
    insert into public.matches(tournament_id,round_number,board_number,white_player_id,black_player_id,pool_number)
      values(p_tournament,r.round,r.board,r.white_id,r.black_id,r.pool);
  end loop;
  if exists (
    select 1 from (
      select round_number,white_player_id as player_id from public.matches where tournament_id=p_tournament
      union all
      select round_number,black_player_id from public.matches where tournament_id=p_tournament
    ) participants group by round_number,player_id having count(*)>1
  ) then raise exception 'Duplicate player within round'; end if;
  update public.tournaments set status='active' where id=p_tournament;
end;
$$;

-- Record an official result once, write the audit row, and complete the event when all games are done.
create or replace function public.finalize_match(p_match uuid, p_result text, p_pgn text, p_editor text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  tid uuid;
begin
  if p_result is null or p_result not in ('1-0', '0-1', '1/2-1/2', 'forfeit-white', 'forfeit-black') then
    raise exception 'Invalid result';
  end if;
  if p_editor is null or length(p_editor) < 3 then raise exception 'Invalid admin'; end if;
  if not exists (select 1 from public.matches where id = p_match) then
    raise exception 'Match not found' using errcode = 'AV404';
  end if;
  -- Serialize results for an event: concurrent final games must see each other's
  -- commits before deciding whether every match has finished.
  select tournament_id into tid from public.matches where id = p_match;
  perform 1 from public.tournaments where id = tid for update;
  if not exists (select 1 from public.tournaments where id = tid and status = 'active') then
    raise exception 'Tournament is not active' using errcode = 'AV409';
  end if;
  update public.matches set result = p_result, pgn = p_pgn, finished_at = now(), revision=1
    where id = p_match and result is null
    returning tournament_id into tid;
  if not found then
    raise exception 'This match is already finalized' using errcode = 'AV409';
  end if;
  insert into public.result_audit (match_id, result, edited_by,pgn) values (p_match, p_result, p_editor,p_pgn);
  if not exists (select 1 from public.matches where tournament_id = tid and result is null) then
    update public.tournaments set status = 'completed' where id = tid and status = 'active';
  end if;
end;
$$;

-- Only the server (service_role) may call these functions.
revoke all on function public.register_existing_player(uuid, uuid) from public, anon, authenticated;
revoke all on function public.unregister_player(uuid, uuid) from public, anon, authenticated;
revoke all on function public.publish_round_robin(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.finalize_match(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.register_existing_player(uuid, uuid) to service_role;
grant execute on function public.unregister_player(uuid, uuid) to service_role;
grant execute on function public.publish_round_robin(uuid, jsonb) to service_role;
grant execute on function public.finalize_match(uuid, text, text, text) to service_role;

-- Corrections retain the old value and reject stale browser revisions.
create or replace function public.correct_match(p_match uuid,p_result text,p_pgn text,p_reason text,p_editor text,p_expected_revision int)
returns void language plpgsql security definer set search_path='' as $$
declare tid uuid; previous public.matches%rowtype;
begin
  if p_result is null or p_result not in ('1-0','0-1','1/2-1/2','forfeit-white','forfeit-black') then raise exception 'Invalid result'; end if;
  if p_reason is null or length(trim(p_reason)) not between 5 and 500 then raise exception 'Explain the correction in 5-500 characters'; end if;
  if p_editor is null or length(p_editor)<3 then raise exception 'Invalid admin'; end if;
  select tournament_id into tid from public.matches where id=p_match;
  if not found then raise exception 'Match not found' using errcode='AV404'; end if;
  perform 1 from public.tournaments where id=tid for update;
  if not exists(select 1 from public.tournaments where id=tid and status in ('active','completed')) then raise exception 'Tournament cannot be edited' using errcode='AV409'; end if;
  select * into previous from public.matches where id=p_match for update;
  if previous.result is null then raise exception 'Record an initial result first' using errcode='AV409'; end if;
  if p_expected_revision is distinct from previous.revision then raise exception 'Result changed. Refresh before correcting it' using errcode='AV409'; end if;
  update public.matches set result=p_result,pgn=p_pgn,revision=previous.revision+1 where id=p_match;
  insert into public.result_audit(match_id,old_result,result,old_pgn,pgn,reason,edited_by,revision)
    values(p_match,previous.result,p_result,previous.pgn,p_pgn,trim(p_reason),p_editor,previous.revision+1);
end;
$$;
revoke all on function public.correct_match(uuid,text,text,text,text,int) from public,anon,authenticated;
grant execute on function public.correct_match(uuid,text,text,text,text,int) to service_role;
