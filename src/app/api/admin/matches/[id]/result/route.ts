import { validateResultPgn } from "@/lib/results";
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
  pgn: z.string().max(40000).default(""),
});

/**
 * POST /api/admin/matches/[id]/result
 * Records the official result (admins only). Finalization and the audit row
 * are written atomically by the finalize_match database function, and a match
 * can be finalized only once.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(404, "Match not found.");

  const body = await parseBody(req, payload);
  if ("response" in body) return body.response;
  const { result, pgn } = body.data;

  // Optional PGN: must be legal and must not contradict the selected result.
  if (pgn.trim()) {
    try {
      validateResultPgn(result, pgn);
    } catch (e) {
      return fail(400, `Invalid PGN: ${e instanceof Error ? e.message : "could not be parsed"}`);
    }
  }

  try {
    const { error } = await getDb().rpc("finalize_match", {
      p_match: id,
      p_result: result,
      p_pgn: pgn.trim() ? pgn : null,
      p_editor: admin.adminId,
    });
    if (error) return dbError(error);
    return ok({ message: "Official result recorded. Standings updated." });
  } catch (e) {
    return unexpected(e);
  }
}

const correctionPayload = payload.extend({
  reason: z.string().trim().min(5).max(500),
  expectedRevision: z.number().int().min(1),
});
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if ("response" in admin) return admin.response;
  const { id } = await params;
  if (!isUuid(id)) return fail(404, "Match not found.");
  const body = await parseBody(req, correctionPayload);
  if ("response" in body) return body.response;
  const { result, pgn, reason, expectedRevision } = body.data;
  try {
    validateResultPgn(result, pgn);
  } catch (error) {
    return fail(400, error instanceof Error ? error.message : "Invalid PGN.");
  }
  try {
    const { error } = await getDb().rpc("correct_match", {
      p_match: id,
      p_result: result,
      p_pgn: pgn.trim() ? pgn : null,
      p_reason: reason,
      p_editor: admin.adminId,
      p_expected_revision: expectedRevision,
    });
    if (error) return dbError(error);
    return ok({ message: "Correction saved with its previous value and reason." });
  } catch (error) {
    return unexpected(error);
  }
}
