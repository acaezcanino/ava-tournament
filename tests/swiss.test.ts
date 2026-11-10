import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  maxSwissRounds,
  nextSwissRound,
  pairSwissRound,
  plannedGames,
  plannedRounds,
  standings,
  suggestedSwissRounds,
  type Player,
  type Result,
  type RoundBye,
  type RoundMatch,
} from "@/lib/tournament";
import { game, makePlayers, named } from "./helpers";

const RESULTS: Exclude<Result, null>[] = ["1-0", "0-1", "1/2-1/2", "1-0", "forfeit-black"];

/** Plays a whole Swiss, cycling through results so scores differ. */
function simulate(players: Player[], rounds: number) {
  const matches: RoundMatch[] = [];
  const byes: RoundBye[] = [];
  let counter = 0;
  for (let round = 1; round <= rounds; round++) {
    const paired = pairSwissRound(players, matches, byes);
    if (paired.byeId) byes.push({ round, playerId: paired.byeId });
    for (const p of paired.pairings) {
      matches.push({
        id: `r${round}b${p.board}`,
        round,
        board: p.board,
        whiteId: p.whiteId,
        blackId: p.blackId,
        result: RESULTS[counter++ % RESULTS.length],
        pgn: null,
      });
    }
  }
  return { matches, byes };
}

const pairKey = (m: { whiteId: string; blackId: string }) =>
  [m.whiteId, m.blackId].sort().join("-");

describe("pairSwissRound", () => {
  it("pairs round 1 top half against bottom half by rating", () => {
    const players: Player[] = [
      { id: "a", name: "A", rating: 2000 },
      { id: "b", name: "B", rating: 1900 },
      { id: "c", name: "C", rating: 1800 },
      { id: "d", name: "D", rating: 1700 },
    ];
    const { pairings, byeId } = pairSwissRound(players, [], []);
    expect(byeId).toBeNull();
    expect(pairings.map(pairKey)).toEqual(["a-c", "b-d"]);
  });

  it("gives the lowest-ranked player the bye in an odd field", () => {
    const players: Player[] = [
      { id: "a", name: "A", rating: 2000 },
      { id: "b", name: "B", rating: 1900 },
      { id: "c", name: "C", rating: 1800 },
    ];
    expect(pairSwissRound(players, [], []).byeId).toBe("c");
  });

  it("pairs players on the same score together", () => {
    const players = named("a", "b", "c", "d");
    const finished = [game("a", "b", "1-0"), game("c", "d", "1-0", 1, 2)];
    const { pairings } = pairSwissRound(players, finished, []);
    expect(pairings.map(pairKey).sort()).toEqual(["a-c", "b-d"]);
  });

  it("refuses to pair while a game is unfinished", () => {
    const players = named("a", "b");
    expect(() => pairSwissRound(players, [game("a", "b", null)], [])).toThrow(/Finish every game/);
  });

  it("leaves out players who left and needs two active players", () => {
    const players: Player[] = [
      ...named("a", "b", "c"),
      { id: "d", name: "d", rating: null, left: true },
    ];
    const { pairings, byeId } = pairSwissRound(players, [], []);
    const seated = [...pairings.flatMap((p) => [p.whiteId, p.blackId]), byeId];
    expect(seated).not.toContain("d");
    expect(() =>
      pairSwissRound([named("a")[0], { id: "b", name: "b", rating: null, left: true }], [], []),
    ).toThrow(/2 active/);
  });

  it("throws when only repeat pairings remain", () => {
    expect(() => pairSwissRound(named("a", "b"), [game("a", "b", "1-0")], [])).toThrow(/repeat/);
  });

  it("is deterministic", () => {
    const players = makePlayers(9);
    expect(pairSwissRound(players, [], [])).toEqual(pairSwissRound(players, [], []));
  });

  for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 16, 17, 32, 33, 64, 128]) {
    const rounds = Math.max(1, Math.floor(n / 2));
    it(`plays ${rounds} valid rounds with ${n} players`, () => {
      const players = makePlayers(n);
      const { matches, byes } = simulate(players, rounds);

      expect(new Set(matches.map(pairKey)).size).toBe(matches.length);
      expect(new Set(byes.map((b) => b.playerId)).size).toBe(byes.length);
      expect(byes).toHaveLength(n % 2 === 1 ? rounds : 0);

      for (let round = 1; round <= rounds; round++) {
        const seated = [
          ...matches.filter((m) => m.round === round).flatMap((m) => [m.whiteId, m.blackId]),
          ...byes.filter((b) => b.round === round).map((b) => b.playerId),
        ];
        expect(seated.sort()).toEqual(players.map((p) => p.id).sort());
      }

      for (const p of players) {
        const whites = matches.filter((m) => m.whiteId === p.id).length;
        const blacks = matches.filter((m) => m.blackId === p.id).length;
        expect(Math.abs(whites - blacks)).toBeLessThanOrEqual(2);
      }
      // The largest fields are stress tests and can exceed the default limit on a busy machine.
    }, 30_000);
  }
});

describe("Swiss standings", () => {
  it("awards one point for a bye without counting a game played", () => {
    const players = named("a", "b", "c");
    const rows = standings(players, [game("a", "b", "1-0")], [{ round: 1, playerId: "c" }]);
    const c = rows.find((r) => r.player.id === "c");
    expect(c?.points).toBe(1);
    expect(c?.played).toBe(0);
    expect(c?.wins).toBe(0);
  });
});

describe("round planning", () => {
  const swiss = { ...DEFAULT_SETTINGS, format: "swiss" as const, swissRounds: 5 };

  it("suggests Swiss rounds within the limit", () => {
    expect(suggestedSwissRounds(8)).toBe(4);
    expect(suggestedSwissRounds(16)).toBe(5);
    expect(suggestedSwissRounds(3)).toBe(2);
    expect(suggestedSwissRounds(2)).toBe(1);
    expect(suggestedSwissRounds(0)).toBe(1);
  });

  it("counts total games for each format", () => {
    expect(plannedGames(DEFAULT_SETTINGS, 6)).toBe(15);
    expect(plannedGames(swiss, 10)).toBe(25);
    expect(plannedGames(swiss, 11)).toBe(25);
  });

  it("calculates round-robin rounds from the number of players", () => {
    expect(plannedRounds(DEFAULT_SETTINGS, 6)).toBe(5);
    expect(plannedRounds(DEFAULT_SETTINGS, 7)).toBe(7);
    expect(plannedRounds(DEFAULT_SETTINGS, 1)).toBe(0);
  });

  it("uses the chosen number of rounds for Swiss", () => {
    expect(plannedRounds(swiss, 40)).toBe(5);
  });

  it("limits Swiss rounds to one fewer than the players", () => {
    expect(maxSwissRounds(6)).toBe(5);
    expect(maxSwissRounds(1)).toBe(1);
  });

  it("offers the next round only when the last one is finished and rounds remain", () => {
    expect(nextSwissRound(0, [], 5)).toBe(1);
    expect(nextSwissRound(1, [game("a", "b", null)], 5)).toBeNull();
    expect(nextSwissRound(1, [game("a", "b", "1-0")], 5)).toBe(2);
    expect(nextSwissRound(5, [game("a", "b", "1-0")], 5)).toBeNull();
  });
});
