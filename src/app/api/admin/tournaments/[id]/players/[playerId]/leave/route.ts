import { getDb } from "@/lib/db";
import { dbError, fail, isUuid, ok, requireAdmin, unexpected } from "../../../../../../_lib/http";

/**
 * POST /api/admin/tournaments/[id]/players/[playerId]/leave
 * Marks a player as having left a tournament in progress. They keep their score and get no
 * more games. The database audits the change and refuses it unless the event is active.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string; playerId: string }> },
) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;

  const { id, playerId } = await params;
  if (!isUuid(id) || !isUuid(playerId)) return fail(404, "Tournament or player not found.");

  try {
    const { error } = await getDb().rpc("mark_player_left", {
      p_tournament: id,
      p_player: playerId,
      p_editor: admin.adminId,
    });
    if (error) return dbError(error);
    return ok({ message: "Player marked as left. They keep their score and get no more games." });
  } catch (e) {
    return unexpected(e);
  }
}
