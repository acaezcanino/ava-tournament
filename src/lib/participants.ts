import { z } from "zod";
import type { Player } from "./tournament";

export const participantDetailsSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    rating: z.number().int().min(0).max(4000).nullable(),
  })
  .strict();
/** Event-scoped snapshots prevent later profile changes from rewriting old rosters. */
export function entryPlayer(entry: {
  players: Player | Player[] | null;
  player_snapshot?: unknown;
}): Player | null {
  const player = Array.isArray(entry.players) ? entry.players[0] : entry.players;
  if (!player) return null;
  const snapshot = entry.player_snapshot;
  const details =
    snapshot && !(typeof snapshot === "object" && Object.keys(snapshot).length === 0)
      ? participantDetailsSchema.parse(snapshot)
      : { name: player.name, rating: player.rating ?? null };
  return { id: player.id, ...details };
}
