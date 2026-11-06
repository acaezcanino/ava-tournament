import { getDb } from "@/lib/db";
import { generateRoundRobin, type Player } from "@/lib/tournament";
import { dbError, fail, isUuid, ok, requireAdmin, unexpected } from "../../../../_lib/http";

/**
 * POST /api/admin/tournaments/[id]/generate
 * Builds the full round-robin schedule once and publishes it atomically.
 * The database function re-validates the schedule and locks registration.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(404, "Tournament not found.");

  try {
    const db = getDb();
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
