-- Run this entire file once in the Supabase SQL Editor.
-- All tables use RLS; they are accessed ONLY by authenticated server routes using
-- SUPABASE_SERVICE_ROLE_KEY. Never send that key to a browser.
create extension if not exists pgcrypto;

create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(), name text not null check(length(name) between 3 and 120),
  venue text not null default '', starts_at timestamptz,
  capacity int not null default 16 check(capacity between 2 and 128),
  status text not null default 'registration' check(status in ('registration','active','completed','cancelled')),
  created_at timestamptz not null default now()
);
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text unique,
  name text not null check(length(trim(name)) between 2 and 100),
  rating int check(rating between 0 and 4000),
  created_at timestamptz not null default now()
);
create table if not exists public.entries (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  seed int,
  created_at timestamptz not null default now(),
  primary key(tournament_id,player_id)
);
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  round_number int not null check(round_number >= 1),
  board_number int not null check(board_number >= 1),
  white_player_id uuid not null references public.players(id),
  black_player_id uuid not null references public.players(id),
  result text check(result in ('1-0','0-1','1/2-1/2','forfeit-white','forfeit-black')),
  pgn text,
  finished_at timestamptz,
  check(white_player_id <> black_player_id),
  unique(tournament_id,round_number,board_number)
);
create table if not exists public.result_audit (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id),
  result text not null,
  edited_by text not null,
  created_at timestamptz not null default now()
);
create index if not exists matches_tournament_round_idx on public.matches(tournament_id,round_number);
create index if not exists entries_player_idx on public.entries(player_id);

alter table public.tournaments enable row level security;
alter table public.players enable row level security;
alter table public.entries enable row level security;
alter table public.matches enable row level security;
alter table public.result_audit enable row level security;
-- No client policies: public and admin access goes through controlled Next.js server endpoints.

create or replace function public.register_existing_player(p_tournament uuid,p_player uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare current_status text; max_players int; participants int;
begin
  select status,capacity into current_status,max_players from public.tournaments where id=p_tournament for update;
  if not found then raise exception 'Tournament not found'; end if;
  if current_status <> 'registration' then raise exception 'Registration is closed'; end if;
  if exists(select 1 from public.entries where tournament_id=p_tournament and player_id=p_player) then return; end if;
  select count(*) into participants from public.entries where tournament_id=p_tournament;
  if participants >= max_players then raise exception 'Tournament is full'; end if;
  insert into public.entries(tournament_id,player_id) values(p_tournament,p_player);
end;
$$;

create or replace function public.publish_round_robin(p_tournament uuid,p_schedule jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare current_status text; n int; expected int; max_round int; r record; seen text[] := '{}'; key_pair text;
begin
  select status into current_status from public.tournaments where id=p_tournament for update;
  if not found then raise exception 'Tournament not found'; end if;
  if current_status <> 'registration' then raise exception 'Pairings already locked'; end if;
  select count(*) into n from public.entries where tournament_id=p_tournament;
  if n < 2 or n > 128 then raise exception 'Require 2-128 players'; end if;
  expected := n*(n-1)/2;
  max_round := case when mod(n,2)=0 then n-1 else n end;
  if jsonb_typeof(p_schedule) <> 'array' or jsonb_array_length(p_schedule) <> expected then
    raise exception 'Incorrect number of matches';
  end if;
  for r in select x.* from jsonb_to_recordset(p_schedule) as x(round int,board int,white_id uuid,black_id uuid) loop
    if r.round not between 1 and max_round or r.board not between 1 and floor(n::numeric/2)::int then raise exception 'Invalid round or board'; end if;
    if r.white_id=r.black_id then raise exception 'Self-pairing'; end if;
    if not exists(select 1 from public.entries where tournament_id=p_tournament and player_id=r.white_id) or
       not exists(select 1 from public.entries where tournament_id=p_tournament and player_id=r.black_id) then
      raise exception 'Non-participant in bracket';
    end if;
    key_pair := least(r.white_id::text,r.black_id::text) || ':' || greatest(r.white_id::text,r.black_id::text);
    if key_pair = any(seen) then raise exception 'Repeated pairing'; end if;
    seen := array_append(seen,key_pair);
    insert into public.matches(tournament_id,round_number,board_number,white_player_id,black_player_id)
      values(p_tournament,r.round,r.board,r.white_id,r.black_id);
  end loop;
  -- Each round must contain distinct players; no one can play twice in a round.
  if exists (
     select 1 from (
       select round_number,player_id,count(*) cnt from (
         select round_number,white_player_id player_id from public.matches where tournament_id=p_tournament
         union all select round_number,black_player_id from public.matches where tournament_id=p_tournament
       ) both_colors group by round_number,player_id having count(*)>1
     ) bad
  ) then raise exception 'Duplicate player within round'; end if;
  update public.tournaments set status='active' where id=p_tournament;
end;
$$;

create or replace function public.finalize_match(p_match uuid,p_result text,p_pgn text,p_editor text)
returns void language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  if p_result not in ('1-0','0-1','1/2-1/2','forfeit-white','forfeit-black') then raise exception 'Invalid result'; end if;
  if p_editor is null or length(p_editor)<3 then raise exception 'Invalid admin'; end if;
  update public.matches set result=p_result,pgn=p_pgn,finished_at=now()
    where id=p_match and result is null returning tournament_id into tid;
  if not found then raise exception 'This match is missing or already finalized'; end if;
  insert into public.result_audit(match_id,result,edited_by) values(p_match,p_result,p_editor);
  if not exists(select 1 from public.matches where tournament_id=tid and result is null) then
    update public.tournaments set status='completed' where id=tid and status='active';
  end if;
end;
$$;

revoke all on function public.register_existing_player(uuid,uuid) from public,anon,authenticated;
revoke all on function public.publish_round_robin(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.finalize_match(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.register_existing_player(uuid,uuid) to service_role;
grant execute on function public.publish_round_robin(uuid,jsonb) to service_role;
grant execute on function public.finalize_match(uuid,text,text,text) to service_role;
