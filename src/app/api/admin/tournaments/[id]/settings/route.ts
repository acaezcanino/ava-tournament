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
import { checkSettings, settingsFields } from "../../../../_lib/settings";

const payload = z.object(settingsFields).superRefine(checkSettings);

/** PUT /api/admin/tournaments/[id]/settings: set format and time control before pairings. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(404, "Tournament not found.");

  const body = await parseBody(req, payload);
  if ("response" in body) return body.response;
  const settings = body.data;

  try {
    const { error } = await getDb().rpc("update_tournament_settings", {
      p_tournament: id,
      p_format: settings.format,
      p_swiss_rounds: settings.swissRounds,
      p_time_type: settings.timeType,
      p_time_minutes: settings.timeMinutes,
      p_time_increment: settings.timeIncrement,
      p_editor: admin.adminId,
    });
    if (error) return dbError(error);
    return ok({ message: "Settings saved." });
  } catch (e) {
    return unexpected(e);
  }
}
