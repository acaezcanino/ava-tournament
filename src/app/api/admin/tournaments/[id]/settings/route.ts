import { z } from "zod";
import { getDb } from "@/lib/db";
import { eventSettingsSchema } from "@/lib/event-settings";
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
  name: z.string().trim().min(3).max(120),
  venue: z.string().trim().max(160),
  settings: eventSettingsSchema,
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;
  const { id } = await params;
  if (!isUuid(id)) return fail(404, "Tournament not found.");
  const body = await parseBody(req, payload);
  if ("response" in body) return body.response;
  try {
    const { error } = await getDb().rpc("update_tournament_settings", {
      p_tournament: id,
      p_name: body.data.name,
      p_venue: body.data.venue,
      p_settings: body.data.settings,
    });
    if (error) return dbError(error);
    return ok({ message: "Event settings saved. Review player assignments before publishing." });
  } catch (error) {
    return unexpected(error);
  }
}
