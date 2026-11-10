import "server-only";
import { createClient } from "@supabase/supabase-js";
import {
  DEFAULT_SETTINGS,
  withoutAbandonedGames,
  type EventSettings,
  type Player,
  type RoundBye,
  type RoundMatch,
  type Result,
} from "./tournament";
import { demoPlayers, demoMatches } from "./demo";

// Env checks are plain boolean reads: importing this file never throws,
// so the app runs in demo mode with no environment variables at all.
export const dbConfigured = Boolean(
  process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
);
export const authConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);
/** True only when both the database and sign-in are available. */
export const liveConfigured = dbConfigured && authConfigured;

/**
 * Supabase client using the service role key. Server-only: this module imports
 * "server-only", so bundling it into client code fails the build. Row Level
 * Security has no client policies, so only this key can reach the data.
 */
export function getDb() {
  if (!dbConfigured) throw new Error("Supabase server environment is not configured");
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Public, secret-free view of a tournament (no Clerk ids). */
export type TournamentData = {
  id: string;
  name: string;
  venue: string;
  startsAt: string | null;
  status: string;
  players: Player[];
  matches: RoundMatch[];
  settings: EventSettings;
  byes: RoundBye[];
  /** Highest round published, even if every game in it was later dropped. */
  roundsPublished: number;
  demo: boolean;
};

/** Fictional preview shown when the database is not configured. Always labelled demo. */
export const fallback: TournamentData = {
  id: "demo",
  name: "Autumn Open · Practice Tournament",
  venue: "San Juan Chess Club",
  startsAt: null,
  status: "demo",
  players: demoPlayers,
  matches: demoMatches,
  settings: DEFAULT_SETTINGS,
  byes: [],
  roundsPublished: 7,
  demo: true,
};

/**
 * Load one tournament with its players and matches.
 * - No `id`: the most recently created tournament.
 * - Without a database: only the demo fallback exists.
 * Returns null when nothing matches; throws on database errors.
 */
export async function loadTournament(id?: string): Promise<TournamentData | null> {
  if (!dbConfigured) return id && id !== "demo" ? null : fallback;

  const db = getDb();
  const base = db
    .from("tournaments")
    .select(
      "id,name,venue,starts_at,status,format,swiss_rounds,time_type,time_minutes,time_increment",
    );
  const { data: t, error: tournamentError } = await (id
    ? base.eq("id", id).maybeSingle()
    : base
        .neq("status", "cancelled")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle());
  if (tournamentError) throw new Error(tournamentError.message);
  if (!t) return null;

  const [entriesRes, matchesRes, byesRes] = await Promise.all([
    db
      .from("entries")
      .select("created_at,left_at,players(id,name,rating)")
      .eq("tournament_id", t.id)
      .order("created_at"),
    db
      .from("matches")
      .select("id,round_number,board_number,white_player_id,black_player_id,result,pgn")
      .eq("tournament_id", t.id)
      .order("round_number")
      .order("board_number"),
    db
      .from("round_byes")
      .select("round_number,player_id")
      .eq("tournament_id", t.id)
      .order("round_number"),
  ]);
  if (entriesRes.error) throw new Error(entriesRes.error.message);
  if (matchesRes.error) throw new Error(matchesRes.error.message);
  if (byesRes.error) throw new Error(byesRes.error.message);

  // PostgREST may type the joined relation as an object or an array.
  const players: Player[] = (entriesRes.data ?? []).flatMap((entry: unknown) => {
    const row = entry as { left_at: string | null; players: Player | Player[] | null };
    const joined = Array.isArray(row.players) ? row.players[0] : row.players;
    if (!joined) return [];
    const player: Player = { id: joined.id, name: joined.name, rating: joined.rating ?? null };
    return [row.left_at ? { ...player, left: true } : player];
  });

  const matches: RoundMatch[] = (matchesRes.data ?? []).map((m) => ({
    id: m.id,
    round: m.round_number,
    board: m.board_number,
    whiteId: m.white_player_id,
    blackId: m.black_player_id,
    result: m.result as Result,
    pgn: m.pgn,
  }));

  const byes: RoundBye[] = (byesRes.data ?? []).map((b) => ({
    round: b.round_number,
    playerId: b.player_id,
  }));

  return {
    id: t.id,
    name: t.name,
    venue: t.venue || "Venue TBA",
    startsAt: t.starts_at,
    status: t.status,
    players,
    matches: withoutAbandonedGames(players, matches),
    settings: {
      format: t.format,
      swissRounds: t.swiss_rounds,
      timeType: t.time_type,
      timeMinutes: t.time_minutes,
      timeIncrement: t.time_increment,
    },
    byes,
    roundsPublished: Math.max(0, ...matches.map((m) => m.round), ...byes.map((b) => b.round)),
    demo: false,
  };
}
