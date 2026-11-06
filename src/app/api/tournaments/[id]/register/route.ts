import { auth, currentUser } from "@clerk/nextjs/server";
import { getDb, liveConfigured } from "@/lib/db";
import { dbError, fail, isUuid, ok, unexpected } from "../../../_lib/http";

/** POST /api/tournaments/[id]/register: the signed-in user joins a tournament. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!liveConfigured) return fail(503, "Registration is not configured.");

  const { userId } = await auth();
  if (!userId) return fail(401, "Sign in first.");

  const { id } = await params;
  if (!isUuid(id)) return fail(404, "Tournament not found.");

  try {
    const user = await currentUser();
    const name =
      [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
      user?.username ||
      `Player ${userId.slice(-6)}`;

    // One player row per Clerk account, reused across tournaments.
    const db = getDb();
    const { data: player, error } = await db
      .from("players")
      .upsert({ clerk_user_id: userId, name }, { onConflict: "clerk_user_id" })
      .select("id")
      .single();
    if (error) return dbError(error);

    const { error: joinError } = await db.rpc("register_existing_player", {
      p_tournament: id,
      p_player: player.id,
    });
    if (joinError) return dbError(joinError);

    return ok({
      message: "You are registered. Check the published pairings when registration closes.",
    });
  } catch (e) {
    return unexpected(e);
  }
}
