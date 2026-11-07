import { describe, expect, it } from "vitest";
import { demoMatches, demoMatchesAt, demoPlayers } from "@/lib/demo";
import { byesByRound, standings } from "@/lib/tournament";

describe("demo data", () => {
  it("has 8 players with unique ids and names", () => {
    expect(demoPlayers).toHaveLength(8);
    expect(new Set(demoPlayers.map((p) => p.id)).size).toBe(8);
    expect(new Set(demoPlayers.map((p) => p.name)).size).toBe(8);
  });

  it("has a full 28-game round robin with rounds 1-2 finished and round 3 in play", () => {
    const now = new Date("2026-01-01T12:00:00Z"),
      m = demoMatchesAt(now);
    expect(m).toHaveLength(28);
    expect(byesByRound(demoPlayers, m).size).toBe(0);
    const r = (n: number) => m.filter((x) => x.round === n);
    expect(
      r(1)
        .concat(r(2))
        .every((x) => x.result && x.pgn === null),
    ).toBe(true);
    expect(
      new Set(
        r(1)
          .concat(r(2))
          .map((x) => x.result),
      ).size,
    ).toBeGreaterThan(2);
    expect(
      r(3)
        .filter((x) => x.result)
        .map((x) => x.board),
    ).toEqual([1]);
    const live = r(3).filter((x) => !x.result);
    expect(live).toHaveLength(3);
    expect(live.every((x) => x.startedAt === "2026-01-01T11:38:00.000Z")).toBe(true);
    expect(m.filter((x) => x.round > 3).every((x) => !x.result && !x.startedAt)).toBe(true);
    expect(demoMatches).toHaveLength(28);
  });

  it("only references demo players", () => {
    const ids = new Set(demoPlayers.map((p) => p.id));
    for (const m of demoMatches) {
      expect(ids.has(m.whiteId)).toBe(true);
      expect(ids.has(m.blackId)).toBe(true);
    }
  });

  it("only awards points for the illustrative finished games", () => {
    const rows = standings(demoPlayers, demoMatchesAt(new Date()));
    expect(rows.reduce((n, r) => n + r.points, 0)).toBe(9);
  });
});
