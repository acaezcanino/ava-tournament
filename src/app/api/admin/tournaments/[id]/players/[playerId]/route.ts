import { getDb } from "@/lib/db";
import { dbError, fail, isUuid, ok, requireAdmin, unexpected } from "../../../../../_lib/http";

/**
 * DELETE /api/admin/tournaments/[id]/players/[playerId]
 * Removes a player from a tournament while it is still in 'registration'.
 * Once pairings exist the database refuses (409), because the schedule is fixed.
 */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; playerId: string }> },
) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;

  const { id, playerId } = await params;
  if (!isUuid(id) || !isUuid(playerId)) return fail(404, "Tournament or player not found.");

  try {
    const { error } = await getDb().rpc("unregister_player", {
      p_tournament: id,
      p_player: playerId,
    });
    if (error) return dbError(error);
    return ok({ message: "Player removed from the tournament." });
  } catch (e) {
    return unexpected(e);
  }
}
