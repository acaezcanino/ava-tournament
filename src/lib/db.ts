import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Player, RoundMatch, Result } from "./tournament";
import { demoPlayers, demoMatches, demoMatchesAt } from "./demo";
import { defaultEventSettings, eventSettingsSchema, type EventSettings } from "./event-settings";
import { entryPlayer } from "./participants";

// Env checks are plain boolean reads: importing this file never throws,
// so the app runs in demo mode with no environment variables at all.
export const dbConfigured = Boolean(
  process.env.ENABLE_LIVE_EVENTS === "true" &&
  (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
  process.env.SUPABASE_SERVICE_ROLE_KEY,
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
  return createClient(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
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
  demo: boolean;
  settings: EventSettings;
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
  demo: true,
  settings: defaultEventSettings(),
};

/**
 * Load one tournament with its players and matches.
 * - No `id`: the most recently created tournament.
 * - Without a database: only the demo fallback exists.
 * Returns null when nothing matches; throws on database errors.
 */
export async function loadTournament(id?: string): Promise<TournamentData | null> {
  const freshDemo = () => ({ ...fallback, matches: demoMatchesAt(new Date()) });
  if (id === "demo") return freshDemo();
  if (!dbConfigured) return id && id !== "demo" ? null : freshDemo();

  const db = getDb();
  const base = db.from("tournaments").select("id,name,venue,starts_at,status,capacity,settings");
  const { data: t, error: tournamentError } = await (id
    ? base.eq("id", id).maybeSingle()
    : base.order("created_at", { ascending: false }).limit(1).maybeSingle());
  if (tournamentError) throw new Error(tournamentError.message);
  if (!t) return null;

  const [entriesRes, matchesRes] = await Promise.all([
    db
      .from("entries")
      .select("created_at,player_id,player_snapshot,players(id,name,rating)")
      .eq("tournament_id", t.id)
      .order("created_at")
      .order("player_id"),
    db
      .from("matches")
      .select(
        "id,round_number,board_number,white_player_id,black_player_id,result,pgn,pool_number,revision,started_at",
      )
      .eq("tournament_id", t.id)
      .order("round_number")
      .order("board_number"),
  ]);
  if (entriesRes.error) throw new Error(entriesRes.error.message);
  if (matchesRes.error) throw new Error(matchesRes.error.message);

  // PostgREST may type the joined relation as an object or an array.
  const players: Player[] = (entriesRes.data ?? [])
    .map((entry: unknown) =>
      entryPlayer(entry as { players: Player | Player[] | null; player_snapshot: unknown }),
    )
    .filter((p): p is Player => Boolean(p))
    .map((p) => ({ id: p.id, name: p.name, rating: p.rating ?? null }));

  const matches: RoundMatch[] = (matchesRes.data ?? []).map((m) => ({
    id: m.id,
    round: m.round_number,
    board: m.board_number,
    whiteId: m.white_player_id,
    blackId: m.black_player_id,
    result: m.result as Result,
    pgn: m.pgn,
    pool: m.pool_number,
    revision: m.revision,
    startedAt: m.started_at,
  }));

  return {
    id: t.id,
    name: t.name,
    venue: t.venue || "Venue TBA",
    startsAt: t.starts_at,
    status: t.status,
    players,
    matches,
    demo: false,
    settings: eventSettingsSchema.parse({ ...t.settings, capacity: t.capacity }),
  };
}

/** Private event activity is loaded only after the admin gate. */
export async function loadAdminActivity(tournamentId: string) {
  const { data, error } = await getDb()
    .from("event_audit")
    .select("id,action,description,edited_by,created_at")
    .eq("tournament_id", tournamentId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    at: row.created_at,
    action: row.action,
    description: row.description,
    editor: row.edited_by,
  }));
}

/** Only call after the administrator gate; these records are never public props. */
export async function loadAdminAudit(tournamentId: string) {
  const { data, error } = await getDb()
    .from("result_audit")
    .select(
      "id,match_id,old_result,result,reason,edited_by,created_at,revision,matches!inner(tournament_id)",
    )
    .eq("matches.tournament_id", tournamentId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    matchId: row.match_id,
    at: row.created_at,
    oldResult: row.old_result as Result,
    result: row.result as Exclude<Result, null>,
    reason: row.reason,
    editor: row.edited_by,
    revision: row.revision,
  }));
}
