import { z } from "zod";
import { getDb } from "@/lib/db";
import { eventSettingsSchema } from "@/lib/event-settings";
import { dbError, fail, ok, parseBody, requireAdmin, unexpected } from "../../_lib/http";

const payload = z.object({
  name: z.string().trim().min(3).max(120),
  venue: z.string().trim().max(160).optional().default(""),
  capacity: z.number().int().min(2).max(128),
  settings: eventSettingsSchema.optional(),
});

/** POST /api/admin/tournaments: create a tournament in 'registration' status. */
export async function POST(req: Request) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;

  const body = await parseBody(req, payload);
  if ("response" in body) return body.response;
  const { name, venue, capacity } = body.data;
  const settings = eventSettingsSchema.safeParse({ ...body.data.settings, capacity });
  if (!settings.success) return fail(400, settings.error.issues[0].message);

  try {
    const db = getDb();

    // This starter runs one event at a time.
    const { data: open, error: lookupError } = await db
      .from("tournaments")
      .select("id")
      .in("status", ["registration", "active"])
      .limit(1);
    if (lookupError) return dbError(lookupError);
    if (open?.length) {
      return fail(
        409,
        "Complete or archive the current event before creating another in this starter.",
      );
    }

    const { data: created, error } = await db
      .from("tournaments")
      .insert({ name, venue, capacity, settings: settings.data, status: "registration" })
      .select("id")
      .single();
    if (error) return dbError(error);

    return ok(
      {
        message: "Tournament created. Add players or share its registration link.",
        id: created.id,
      },
      201,
    );
  } catch (e) {
    return unexpected(e);
  }
}
