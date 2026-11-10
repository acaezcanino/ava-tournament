import { getDb, loadTournament } from "@/lib/db";
import {
  generateRoundRobin,
  maxSwissRounds,
  pairSwissRound,
  type Player,
  type SwissRound,
} from "@/lib/tournament";
import { dbError, fail, isUuid, ok, requireAdmin, unexpected } from "../../../../_lib/http";

/**
 * POST /api/admin/tournaments/[id]/generate
 * Round robin: builds the full schedule once. Swiss: pairs the next round from current scores.
 * The database functions re-validate the pairings and lock registration.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(404, "Tournament not found.");

  try {
    const db = getDb();
    const tournament = await loadTournament(id);
    if (!tournament) return fail(404, "Tournament not found.");

    if (tournament.settings.format === "swiss") {
      const { players, matches, byes, settings, roundsPublished } = tournament;
      if (roundsPublished === 0 && (settings.swissRounds ?? 0) > maxSwissRounds(players.length)) {
        return fail(
          400,
          `${players.length} players can play at most ${maxSwissRounds(players.length)} Swiss rounds.`,
        );
      }
      let paired: SwissRound;
      try {
        paired = pairSwissRound(players, matches, byes);
      } catch (e) {
        return fail(409, e instanceof Error ? e.message : "Could not pair this round.");
      }
      const { data: round, error: swissError } = await db.rpc("publish_swiss_round", {
        p_tournament: id,
        p_pairings: paired.pairings.map((p) => ({ white_id: p.whiteId, black_id: p.blackId })),
        p_bye: paired.byeId,
        p_editor: admin.adminId,
      });
      if (swissError) return dbError(swissError);
      return ok({ message: `Round ${round} published with ${paired.pairings.length} boards.` });
    }

    const { data: entries, error } = await db
      .from("entries")
      .select("player_id")
      .eq("tournament_id", id)
      .order("created_at");
    if (error) return dbError(error);

    // Only ids matter for scheduling.
    const players: Player[] = (entries ?? []).map((e) => ({
      id: e.player_id,
      name: "",
      rating: null,
    }));
    if (players.length < 2)
      return fail(400, "At least 2 players are required to generate pairings.");

    const schedule = generateRoundRobin(players);
    const records = schedule.map((m) => ({
      round: m.round,
      board: m.board,
      white_id: m.whiteId,
      black_id: m.blackId,
    }));

    const { error: publishError } = await db.rpc("publish_round_robin", {
      p_tournament: id,
      p_schedule: records,
    });
    if (publishError) return dbError(publishError);

    const rounds = new Set(schedule.map((m) => m.round)).size;
    return ok({ message: `Published ${schedule.length} matches across ${rounds} rounds.` });
  } catch (e) {
    return unexpected(e);
  }
}
