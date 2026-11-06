import { describe, expect, it } from "vitest";
import { byesByRound, generateRoundRobin, roundsCount } from "@/lib/tournament";
import { makePlayers } from "./helpers";

describe("schedule invariants for n = 2..20", () => {
  for (let n = 2; n <= 20; n++) {
    describe(`n = ${n}`, () => {
      const players = makePlayers(n);
      const matches = generateRoundRobin(players);

      it("plays every unordered pair exactly once", () => {
        const pairs = matches.map((m) => [m.whiteId, m.blackId].sort().join("|"));
        expect(pairs).toHaveLength((n * (n - 1)) / 2);
        expect(new Set(pairs).size).toBe(pairs.length);
        expect(matches.every((m) => m.whiteId !== m.blackId)).toBe(true);
      });

      it("never seats a player twice in a round and has the right round count", () => {
        const rounds = new Set(matches.map((m) => m.round));
        expect(rounds.size).toBe(n % 2 === 0 ? n - 1 : n);
        expect(rounds.size).toBe(roundsCount(n));
        for (const round of rounds) {
          const ids = matches
            .filter((m) => m.round === round)
            .flatMap((m) => [m.whiteId, m.blackId]);
          expect(new Set(ids).size).toBe(ids.length);
        }
      });

      it("gives each player exactly one bye when n is odd and none when even", () => {
        const byes = byesByRound(players, matches);
        const counts = new Map<string, number>();
        for (const ids of byes.values())
          for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
        if (n % 2 === 0) {
          expect(byes.size).toBe(0);
        } else {
          expect(byes.size).toBe(n);
          for (const p of players) expect(counts.get(p.id)).toBe(1);
          for (const ids of byes.values()) expect(ids).toHaveLength(1);
        }
      });

      it("balances colors within one game", () => {
        for (const p of players) {
          const w = matches.filter((m) => m.whiteId === p.id).length;
          const b = matches.filter((m) => m.blackId === p.id).length;
          expect(w + b).toBe(n - 1);
          expect(Math.abs(w - b)).toBeLessThanOrEqual(1);
        }
      });

      it("numbers boards from 1 within each round, with unique ids and no results", () => {
        expect(new Set(matches.map((m) => m.id)).size).toBe(matches.length);
        for (const round of new Set(matches.map((m) => m.round))) {
          const boards = matches.filter((m) => m.round === round).map((m) => m.board);
          expect(boards).toEqual(boards.map((_, i) => i + 1));
        }
        expect(matches.every((m) => m.result === null && m.pgn === null)).toBe(true);
      });
    });
  }
});

describe("determinism and input validation", () => {
  it("returns the same schedule for the same input", () => {
    const a = generateRoundRobin(makePlayers(9));
    const b = generateRoundRobin(makePlayers(9));
    expect(b).toEqual(a);
  });

  it("depends on player order only, not on ratings or names", () => {
    const base = makePlayers(6);
    const renamed = base.map((p) => ({ ...p, name: `Z${p.id}`, rating: 2000 }));
    expect(generateRoundRobin(renamed)).toEqual(generateRoundRobin(base));
  });

  it("throws for 0, 1 and 129 players", () => {
    expect(() => generateRoundRobin(makePlayers(0))).toThrow();
    expect(() => generateRoundRobin(makePlayers(1))).toThrow();
    expect(() => generateRoundRobin(makePlayers(129))).toThrow();
  });

  it("accepts the 128-player maximum", () => {
    expect(generateRoundRobin(makePlayers(128))).toHaveLength((128 * 127) / 2);
  });

  it("throws on duplicate ids", () => {
    const players = makePlayers(4);
    players[3] = { ...players[3], id: players[0].id };
    expect(() => generateRoundRobin(players)).toThrow(/duplicate/i);
  });

  it("treats an empty-string id as a real player, not a bye", () => {
    const players = makePlayers(4);
    players[0] = { ...players[0], id: "" };
    expect(generateRoundRobin(players)).toHaveLength(6);
  });
});

describe("byesByRound", () => {
  it("is empty for even player counts", () => {
    const players = makePlayers(6);
    expect(byesByRound(players, generateRoundRobin(players)).size).toBe(0);
  });

  it("lists the one resting player per round for odd counts", () => {
    const players = makePlayers(5);
    const matches = generateRoundRobin(players);
    const byes = byesByRound(players, matches);
    expect([...byes.keys()]).toEqual([1, 2, 3, 4, 5]);
    for (const [round, ids] of byes) {
      const playing = matches
        .filter((m) => m.round === round)
        .flatMap((m) => [m.whiteId, m.blackId]);
      expect(playing).not.toContain(ids[0]);
    }
  });
});

describe("roundsCount", () => {
  it("is n-1 for even n and n for odd n", () => {
    expect(roundsCount(2)).toBe(1);
    expect(roundsCount(8)).toBe(7);
    expect(roundsCount(3)).toBe(3);
    expect(roundsCount(9)).toBe(9);
  });
});
