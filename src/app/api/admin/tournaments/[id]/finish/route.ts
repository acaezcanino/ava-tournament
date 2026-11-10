import { getDb } from "@/lib/db";
import { dbError, fail, isUuid, ok, requireAdmin, unexpected } from "../../../../_lib/http";

/** POST /api/admin/tournaments/[id]/finish: end a Swiss before its planned last round. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(404, "Tournament not found.");

  try {
    const { error } = await getDb().rpc("finish_swiss", {
      p_tournament: id,
      p_editor: admin.adminId,
    });
    if (error) return dbError(error);
    return ok({ message: "Tournament finished." });
  } catch (e) {
    return unexpected(e);
  }
}
