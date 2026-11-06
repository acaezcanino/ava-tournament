import { loadTournament } from "@/lib/db";
import { fail, isUuid, unexpected } from "../../_lib/http";
import { NextResponse } from "next/server";

/**
 * GET /api/tournaments/[id]: public read of a tournament (players and matches).
 * Returns TournamentData only: no Clerk ids and no secrets. `id` may be "demo"
 * when the database is not configured.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id !== "demo" && !isUuid(id)) return fail(404, "Tournament not found.");

  try {
    const data = await loadTournament(id);
    if (!data) return fail(404, "Tournament not found.");
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return unexpected(e);
  }
}
