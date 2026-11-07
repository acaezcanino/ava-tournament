import { z } from "zod";
import type { Player } from "./tournament";

export const eventSettingsSchema = z
  .object({
    capacity: z.number().int().min(2).max(128).default(16),
    poolCount: z.number().int().min(1).max(64).default(1),
    minutes: z.number().int().min(1).max(240).default(10),
    increment: z.number().int().min(0).max(120).default(5),
    rules: z.string().trim().max(2000).default(""),
    playerPools: z.record(z.string(), z.number().int().min(1).max(64)).default({}),
  })
  .superRefine((settings, ctx) => {
    if (settings.poolCount * 2 > settings.capacity) {
      ctx.addIssue({
        code: "custom",
        path: ["poolCount"],
        message: "Allow at least two players per pool.",
      });
    }
    if (Object.values(settings.playerPools).some((pool) => pool > settings.poolCount)) {
      ctx.addIssue({
        code: "custom",
        path: ["playerPools"],
        message: "A player is assigned to a nonexistent pool.",
      });
    }
  });

export type EventSettings = z.infer<typeof eventSettingsSchema>;
export const defaultEventSettings = (): EventSettings => eventSettingsSchema.parse({});

export type Pool = { number: number; name: string; players: Player[] };

/** Default distribution follows registration order; explicit organizer choices override it.
 * The roster and assignments are locked together when the schedule is published.
 */
export function eventPools(players: Player[], input: EventSettings): Pool[] {
  const settings = eventSettingsSchema.parse(input);
  const pools: Pool[] = Array.from({ length: settings.poolCount }, (_, i) => ({
    number: i + 1,
    name: settings.poolCount === 1 ? "All players" : `Pool ${i + 1}`,
    players: [],
  }));
  players.forEach((player, index) => {
    const number = settings.playerPools[player.id] ?? (index % settings.poolCount) + 1;
    pools[number - 1].players.push(player);
  });
  return pools;
}

export function schedulePreview(players: Player[], settings: EventSettings) {
  const pools = eventPools(players, settings).map((pool) => {
    const n = pool.players.length;
    return { ...pool, rounds: n < 2 ? 0 : n % 2 ? n : n - 1, games: (n * (n - 1)) / 2 };
  });
  const error =
    players.length > settings.capacity
      ? "Capacity is below the registered player count."
      : pools.some((pool) => pool.players.length < 2)
        ? "Every pool needs at least two players before publishing."
        : "";
  return {
    pools,
    rounds: Math.max(0, ...pools.map((pool) => pool.rounds)),
    games: pools.reduce((sum, pool) => sum + pool.games, 0),
    error,
  };
}
