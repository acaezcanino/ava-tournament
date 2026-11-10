import { getDb } from "@/lib/db";
import { dbError, fail, isUuid, ok, requireAdmin, unexpected } from "../../../../_lib/http";

/** POST /api/admin/tournaments/[id]/discard: drop a tournament before any result is entered. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(404, "Tournament not found.");

  try {
    const { error } = await getDb().rpc("discard_tournament", {
      p_tournament: id,
      p_editor: admin.adminId,
    });
    if (error) return dbError(error);
    return ok({ message: "Tournament discarded." });
  } catch (e) {
    return unexpected(e);
  }
}
