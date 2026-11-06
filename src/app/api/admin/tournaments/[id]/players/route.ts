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
  name: z.string().trim().min(2).max(100),
  // Optional imported seed rating (display only; there is no internal Elo engine).
  rating: z.number().int().min(0).max(4000).optional(),
});

/** POST /api/admin/tournaments/[id]/players: add a player without a Clerk account. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(404, "Tournament not found.");

  const body = await parseBody(req, payload);
  if ("response" in body) return body.response;
  const { name, rating } = body.data;

  try {
    const db = getDb();
    const { data: player, error } = await db
      .from("players")
      .insert({ name, rating: rating ?? null })
      .select("id")
      .single();
    if (error) return dbError(error);

    const { error: joinError } = await db.rpc("register_existing_player", {
      p_tournament: id,
      p_player: player.id,
    });
    if (joinError) {
      // Roll back the orphan player row; the entry was never created.
      await db.from("players").delete().eq("id", player.id);
      return dbError(joinError);
    }
    return ok({ message: `${name} registered.`, playerId: player.id }, 201);
  } catch (e) {
    return unexpected(e);
  }
}
