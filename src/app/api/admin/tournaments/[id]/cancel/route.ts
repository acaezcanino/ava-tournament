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
  reason: z.string().trim().min(5).max(500),
  expectedStatus: z.enum(["registration", "active"]),
});
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;
  const { id } = await params;
  if (!isUuid(id)) return fail(404, "Tournament not found.");
  const body = await parseBody(req, payload);
  if ("response" in body) return body.response;
  try {
    const { error } = await getDb().rpc("cancel_tournament", {
      p_tournament: id,
      p_reason: body.data.reason,
      p_editor: admin.adminId,
      p_expected_status: body.data.expectedStatus,
    });
    if (error) return dbError(error);
    return ok({ message: "Event cancelled. All existing records were preserved." });
  } catch (error) {
    return unexpected(error);
  }
}
