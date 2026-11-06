-- =====================================================================
-- !!!  DANGER: THIS FILE DELETES DATA PERMANENTLY  !!!
--
-- It removes the tables, policies and functions created by the OLD Vite
-- prototype (legacy/vite-supabase-prototype/supabase/schema.sql):
--   tables:    games, rounds, elo_history, entries, sections, player_pins,
--              admins, players, tournaments
--   functions: is_admin(), set_player_pin(uuid, text), member_login(text, text)
--   (their RLS policies are dropped together with the tables)
--
-- ONLY run this after the project owner has confirmed that the old tables
-- hold NO data she needs (members, ratings, PINs, past tournaments).
-- Export first: Supabase dashboard -> Table Editor -> each table -> Export
-- to CSV, or Database -> Backups. There is NO undo.
--
-- Safer alternative: create a brand-new Supabase project and run
-- supabase/schema.sql there. Nothing old is touched.
--
-- Safety check: the script does nothing unless it recognises the old
-- prototype (players.nickname exists). It will not wipe the NEW schema.
-- It does not touch auth.users (Supabase Auth accounts).
--
-- After this succeeds, run supabase/schema.sql.
-- =====================================================================
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'players' and column_name = 'nickname'
  ) then
    raise notice 'Old prototype not detected (players.nickname missing). Nothing was dropped.';
    return;
  end if;

  -- Children first, then parents. CASCADE also removes policies and dependent constraints.
  drop table if exists public.games cascade;
  drop table if exists public.rounds cascade;
  drop table if exists public.elo_history cascade;
  drop table if exists public.entries cascade;
  drop table if exists public.sections cascade;
  drop table if exists public.player_pins cascade;
  drop table if exists public.admins cascade;
  drop table if exists public.players cascade;
  drop table if exists public.tournaments cascade;

  drop function if exists public.is_admin();
  drop function if exists public.set_player_pin(uuid, text);
  drop function if exists public.member_login(text, text);

  raise notice 'Old prototype objects dropped. Now run supabase/schema.sql.';
end
$$;
