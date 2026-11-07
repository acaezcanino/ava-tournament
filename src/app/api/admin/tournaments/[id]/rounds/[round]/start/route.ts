import { getDb } from "@/lib/db";
import { dbError, fail, isUuid, ok, requireAdmin, unexpected } from "../../../../../../_lib/http";

type Context = { params: Promise<{ id: string; round: string }> };

/** Runs one audited round function as the verified admin. Both functions lock the event. */
async function roundAction(
  { params }: Context,
  fn: "start_round" | "undo_round_start",
  message: (round: number) => string,
) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;
  const { id, round } = await params;
  if (!isUuid(id)) return fail(404, "Tournament not found.");
  const n = /^\d+$/.test(round) ? Number(round) : 0;
  if (!Number.isSafeInteger(n) || n < 1 || n > 127) return fail(404, "Round not found.");
  try {
    const { error } = await getDb().rpc(fn, {
      p_tournament: id,
      p_round: n,
      p_editor: admin.adminId,
    });
    if (error) return dbError(error);
    return ok({ message: message(n) });
  } catch (error) {
    return unexpected(error);
  }
}

/** POST: start every open game in the round. */
export function POST(_req: Request, context: Context) {
  return roundAction(context, "start_round", (n) => `Round ${n} started.`);
}

/** DELETE: undo a mistaken start. Recorded results are never changed. */
export function DELETE(_req: Request, context: Context) {
  return roundAction(context, "undo_round_start", (n) => `Start of round ${n} undone.`);
}
