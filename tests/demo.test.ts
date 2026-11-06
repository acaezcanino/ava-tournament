import { describe, expect, it } from "vitest";
import { demoMatches, demoPlayers } from "@/lib/demo";
import { byesByRound, standings } from "@/lib/tournament";

describe("demo data", () => {
  it("has 8 players with unique ids and names", () => {
    expect(demoPlayers).toHaveLength(8);
    expect(new Set(demoPlayers.map((p) => p.id)).size).toBe(8);
    expect(new Set(demoPlayers.map((p) => p.name)).size).toBe(8);
  });

  it("has a full 28-game round robin that is entirely pending", () => {
    expect(demoMatches).toHaveLength(28);
    expect(demoMatches.every((m) => m.result === null && m.pgn === null)).toBe(true);
    expect(byesByRound(demoPlayers, demoMatches).size).toBe(0);
  });

  it("only references demo players", () => {
    const ids = new Set(demoPlayers.map((p) => p.id));
    for (const m of demoMatches) {
      expect(ids.has(m.whiteId)).toBe(true);
      expect(ids.has(m.blackId)).toBe(true);
    }
  });

  it("starts with everyone on zero points", () => {
    expect(standings(demoPlayers, demoMatches).every((r) => r.points === 0 && r.place === 1)).toBe(
      true,
    );
  });
});
