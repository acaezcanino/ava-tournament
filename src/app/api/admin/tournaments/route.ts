import { z } from "zod";
import { getDb } from "@/lib/db";
import { firstDuplicateName, MAX_PLAYERS, MIN_PLAYERS } from "@/lib/tournament";
import { dbError, ok, parseBody, requireAdmin, unexpected } from "../../_lib/http";
import { checkSettings, settingsFields } from "../../_lib/settings";

const payload = z
  .object({
    name: z.string().trim().min(3).max(120),
    venue: z.string().trim().max(160).optional().default(""),
    settings: z.object(settingsFields).superRefine(checkSettings),
    names: z.array(z.string().trim().min(2).max(100)).min(MIN_PLAYERS).max(MAX_PLAYERS),
  })
  .superRefine((setup, ctx) => {
    const duplicate = firstDuplicateName(setup.names);
    if (duplicate) ctx.addIssue({ code: "custom", message: `${duplicate} is listed twice.` });
  });

/** POST /api/admin/tournaments: create a tournament with its settings and players at once. */
export async function POST(req: Request) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;

  const body = await parseBody(req, payload);
  if ("response" in body) return body.response;
  const { name, venue, settings, names } = body.data;

  try {
    const { data: id, error } = await getDb().rpc("create_tournament", {
      p_name: name,
      p_venue: venue,
      p_format: settings.format,
      p_swiss_rounds: settings.swissRounds,
      p_time_type: settings.timeType,
      p_time_minutes: settings.timeMinutes,
      p_time_increment: settings.timeIncrement,
      p_names: names,
      p_editor: admin.adminId,
    });
    if (error) return dbError(error);
    return ok({ message: "Tournament created.", id }, 201);
  } catch (e) {
    return unexpected(e);
  }
}
