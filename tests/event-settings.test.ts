import { describe, expect, it } from "vitest";
import {
  defaultEventSettings,
  eventPools,
  eventSettingsSchema,
  schedulePreview,
} from "@/lib/event-settings";
import { generateEventSchedule } from "@/lib/event-schedule";
import { standings, nextOpponent } from "@/lib/tournament";
import { makePlayers } from "./helpers";

describe("dynamic event settings", () => {
  it("keeps a normal eight-player event at seven rounds and 28 games", () => {
    const preview = schedulePreview(makePlayers(8), defaultEventSettings());
    expect([preview.rounds, preview.games, preview.error]).toEqual([7, 28, ""]);
  });
  it("recalculates eight players as two independent pools of four", () => {
    const players = makePlayers(8),
      settings = { ...defaultEventSettings(), poolCount: 2 };
    const preview = schedulePreview(players, settings),
      matches = generateEventSchedule(players, settings);
    expect([preview.rounds, preview.games]).toEqual([3, 12]);
    for (const pool of eventPools(players, settings)) {
      const games = matches.filter((m) => m.pool === pool.number),
        ids = new Set(pool.players.map((p) => p.id));
      expect(games).toHaveLength(6);
      expect(games.every((m) => ids.has(m.whiteId) && ids.has(m.blackId))).toBe(true);
      expect(new Set(games.map((m) => [m.whiteId, m.blackId].sort().join(":"))).size).toBe(6);
    }
    for (const round of new Set(matches.map((m) => m.round))) {
      const games = matches.filter((m) => m.round === round);
      expect(new Set(games.map((m) => m.board)).size).toBe(games.length);
    }
    expect(new Set(matches.map((m) => m.id)).size).toBe(matches.length);
  });
  it("honors manual placement and handles unequal odd/even pool sizes", () => {
    const players = makePlayers(7),
      settings = {
        ...defaultEventSettings(),
        poolCount: 2,
        playerPools: { p0: 1, p1: 1, p2: 1, p3: 2, p4: 2, p5: 2, p6: 2 },
      };
    const pools = eventPools(players, settings),
      games = generateEventSchedule(players, settings);
    expect(pools.map((p) => p.players.length)).toEqual([3, 4]);
    expect(games).toHaveLength(9);
    const firstPool = games.filter((m) => m.pool === 1);
    for (const p of pools[0].players)
      expect(firstPool.filter((m) => m.whiteId === p.id || m.blackId === p.id)).toHaveLength(2);
    expect(standings(pools[0].players, firstPool).every((r) => r.points === 0)).toBe(true);
  });
  it("blocks empty or single-player pools, roster overflow and invalid settings", () => {
    const settings = { ...defaultEventSettings(), poolCount: 2 };
    expect(() => generateEventSchedule(makePlayers(3), settings)).toThrow(/two players/);
    expect(() => generateEventSchedule(makePlayers(5), { ...settings, capacity: 4 })).toThrow(
      /Capacity/,
    );
    for (const input of [
      { capacity: 129 },
      { poolCount: 0 },
      { poolCount: 9 },
      { minutes: 0 },
      { increment: -1 },
      { poolCount: 2, playerPools: { p0: 3 } },
    ])
      expect(eventSettingsSchema.safeParse(input).success).toBe(false);
  });
  it("keeps a published schedule and next opponent independent of results", () => {
    const players = makePlayers(8),
      settings = { ...defaultEventSettings(), poolCount: 2 },
      games = generateEventSchedule(players, settings);
    const original = structuredClone(games);
    const finished = games.map((m) => ({
      ...m,
      result: m.round === 1 ? ("1/2-1/2" as const) : null,
    }));
    for (const p of players) expect(nextOpponent(p.id, finished, players)?.match.round).toBe(2);
    expect(games).toEqual(original);
    expect(generateEventSchedule(players, settings)).toEqual(original);
  });
  it("rejects duplicate and empty player IDs across pools", () => {
    const players = makePlayers(4),
      settings = { ...defaultEventSettings(), poolCount: 2 };
    expect(() =>
      generateEventSchedule([players[0], players[0], players[2], players[3]], settings),
    ).toThrow(/Duplicate/);
    expect(() =>
      generateEventSchedule([{ ...players[0], id: "" }, ...players.slice(1)], settings),
    ).toThrow(/empty/);
  });
});
