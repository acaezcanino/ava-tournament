import { describe, expect, it } from "vitest";
import {
  byesByRound,
  currentRound,
  generateRoundRobin,
  nextOpponent,
  standings,
  withoutAbandonedGames,
  type Player,
  type RoundMatch,
} from "@/lib/tournament";
import { makePlayers } from "./helpers";

const players = makePlayers(4);
const schedule = generateRoundRobin(players);
const leaving = "p0";
const withLeft: Player[] = players.map((p) => (p.id === leaving ? { ...p, left: true } : p));
const involves = (m: RoundMatch, id: string) => m.whiteId === id || m.blackId === id;

/** Round 1 finished: the leaving player's game is won by White. */
const afterRoundOne = schedule.map((m) => (m.round === 1 ? { ...m, result: "1-0" as const } : m));

describe("withoutAbandonedGames", () => {
  it("changes nothing when nobody has left", () => {
    expect(withoutAbandonedGames(players, schedule)).toEqual(schedule);
  });

  it("drops every unfinished game of the player who left", () => {
    const kept = withoutAbandonedGames(withLeft, afterRoundOne);
    expect(kept.filter((m) => involves(m, leaving) && !m.result)).toEqual([]);
  });

  it("keeps the finished games of the player who left", () => {
    const kept = withoutAbandonedGames(withLeft, afterRoundOne);
    expect(kept.filter((m) => involves(m, leaving) && m.result)).toHaveLength(1);
  });

  it("keeps games between the remaining players and never creates new pairings", () => {
    const kept = withoutAbandonedGames(withLeft, afterRoundOne);
    expect(kept.filter((m) => !involves(m, leaving))).toEqual(
      afterRoundOne.filter((m) => !involves(m, leaving)),
    );
    for (const m of kept) expect(afterRoundOne).toContainEqual(m);
  });
});

describe("a player who left", () => {
  const kept = withoutAbandonedGames(withLeft, afterRoundOne);

  it("stays in the standings with the same score", () => {
    const before = standings(players, afterRoundOne).find((r) => r.player.id === leaving);
    const after = standings(withLeft, kept).find((r) => r.player.id === leaving);
    expect(after?.points).toBe(before?.points);
    expect(after?.played).toBe(1);
  });

  it("has no next opponent, and nobody is paired against them", () => {
    expect(nextOpponent(leaving, kept, withLeft)).toBeNull();
    for (const p of players.slice(1)) {
      expect(nextOpponent(p.id, kept, withLeft)?.opponent.id).not.toBe(leaving);
    }
  });

  it("is not listed as having a bye, but their opponent is", () => {
    const byes = byesByRound(withLeft, kept);
    const resting = [...byes.values()].flat();
    expect(resting).not.toContain(leaving);
    expect(resting.length).toBeGreaterThan(0);
  });

  it("does not hold up the current round", () => {
    const onlyAbandonedLeft = schedule.map((m) =>
      involves(m, leaving) ? m : { ...m, result: "1/2-1/2" as const },
    );
    expect(currentRound(onlyAbandonedLeft)).not.toBeNull();
    expect(currentRound(withoutAbandonedGames(withLeft, onlyAbandonedLeft))).toBeNull();
  });
});
