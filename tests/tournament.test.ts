import { describe, expect, it } from "vitest";
import { generateRoundRobin, nextOpponent, standings } from "@/lib/tournament";
import { makePlayers } from "./helpers";

for (const n of [2, 3, 4, 5, 7, 8, 16, 32]) {
  describe(`${n} player round robin`, () => {
    it("schedules each pair once with no duplicate player in the same round", () => {
      const players = makePlayers(n);
      const matches = generateRoundRobin(players);
      expect(matches).toHaveLength((n * (n - 1)) / 2);
      expect(new Set(matches.map((m) => [m.whiteId, m.blackId].sort().join("-"))).size).toBe(
        matches.length,
      );
      for (const round of new Set(matches.map((m) => m.round))) {
        const participants = matches
          .filter((m) => m.round === round)
          .flatMap((m) => [m.whiteId, m.blackId]);
        expect(new Set(participants).size).toBe(participants.length);
        expect(participants.length).toBe(n % 2 ? n - 1 : n);
      }
      for (const p of players) {
        const whites = matches.filter((m) => m.whiteId === p.id).length;
        const blacks = matches.filter((m) => m.blackId === p.id).length;
        expect(whites + blacks).toBe(n - 1);
        expect(Math.abs(whites - blacks)).toBeLessThanOrEqual(1);
      }
    });
  });
}

it("calculates win/draw/loss standings and next round without Swiss re-pairing", () => {
  const players = makePlayers(4);
  const matches = generateRoundRobin(players);
  const first = { ...matches[0], result: "1-0" as const };
  const second = { ...matches[1], result: "1/2-1/2" as const };
  const all = [first, second, ...matches.slice(2)];
  const scores = standings(players, all);
  expect(scores.reduce((sum, s) => sum + s.points, 0)).toBe(2);
  expect(scores.reduce((sum, s) => sum + s.played, 0)).toBe(4);
  const future = nextOpponent(first.whiteId, all, players);
  expect(future?.match.round).toBeGreaterThan(1);
});

it("rejects duplicate player ids", () => {
  const [p] = makePlayers(1);
  expect(() => generateRoundRobin([p, p])).toThrow();
});
