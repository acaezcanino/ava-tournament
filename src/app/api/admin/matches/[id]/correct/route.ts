import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  dbError,
  fail,
  isUuid,
  ok,
  parseBody,
  requireAdmin,
  unexpected,
} from "../../../../_lib/http";

const payload = z.object({
  result: z.enum(["1-0", "0-1", "1/2-1/2", "forfeit-white", "forfeit-black"]),
});

/**
 * POST /api/admin/matches/[id]/correct
 * Replaces a saved result (admins only). The database keeps the old and new
 * result in the audit log and leaves all pairings unchanged.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(404, "Match not found.");

  const body = await parseBody(req, payload);
  if ("response" in body) return body.response;

  try {
    const { error } = await getDb().rpc("correct_match", {
      p_match: id,
      p_result: body.data.result,
      p_editor: admin.adminId,
    });
    if (error) return dbError(error);
    return ok({ message: "Result corrected." });
  } catch (e) {
    return unexpected(e);
  }
}
