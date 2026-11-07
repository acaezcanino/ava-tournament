import { getDb } from "@/lib/db";
import { dbError, fail, isUuid, ok, requireAdmin, unexpected } from "../../../../../../_lib/http";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string; round: string }> },
) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;
  const { id, round } = await params;
  if (!isUuid(id)) return fail(404, "Tournament not found.");
  const n = /^\d+$/.test(round) ? Number(round) : 0;
  if (!Number.isSafeInteger(n) || n < 1 || n > 127) return fail(404, "Round not found.");
  try {
    const { error } = await getDb().rpc("start_round", {
      p_tournament: id,
      p_round: n,
      p_editor: admin.adminId,
    });
    if (error) return dbError(error);
    return ok({ message: `Round ${n} started.` });
  } catch (error) {
    return unexpected(error);
  }
}
