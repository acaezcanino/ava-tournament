import { getDb } from "@/lib/db";
import { type Player } from "@/lib/tournament";
import { generateEventSchedule } from "@/lib/event-schedule";
import { eventSettingsSchema, schedulePreview } from "@/lib/event-settings";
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
    const { data: event, error: eventError } = await db
      .from("tournaments")
      .select("settings,capacity")
      .eq("id", id)
      .maybeSingle();
    if (eventError) return dbError(eventError);
    if (!event) return fail(404, "Tournament not found.");
    const settings = eventSettingsSchema.parse({ ...event.settings, capacity: event.capacity });
    const { data: entries, error } = await db
      .from("entries")
      .select("player_id")
      .eq("tournament_id", id)
      .order("created_at")
      .order("player_id");
    if (error) return dbError(error);

    // Only ids matter for scheduling.
    const players: Player[] = (entries ?? []).map((e) => ({
      id: e.player_id,
      name: "",
      rating: null,
    }));
    if (players.length < 2)
      return fail(400, "At least 2 players are required to generate pairings.");

    const preview = schedulePreview(players, settings);
    if (preview.error) return fail(400, preview.error);
    const schedule = generateEventSchedule(players, settings);
    const records = schedule.map((m) => ({
      round: m.round,
      board: m.board,
      white_id: m.whiteId,
      black_id: m.blackId,
      pool: m.pool,
    }));

    const { error: publishError } = await db.rpc("publish_round_robin", {
      p_tournament: id,
      p_schedule: { settings, matches: records },
    });
    if (publishError) return dbError(publishError);

    const rounds = new Set(schedule.map((m) => m.round)).size;
    return ok({ message: `Published ${schedule.length} matches across ${rounds} rounds.` });
  } catch (e) {
    return unexpected(e);
  }
}
