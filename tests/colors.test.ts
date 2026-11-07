import { describe, expect, it } from "vitest";
import {
  byesByRound,
  generateLegacyRoundRobin,
  generateRoundRobin,
  roundsCount,
  type Player,
  type RoundMatch,
} from "@/lib/tournament";
import { generateEventSchedule } from "@/lib/event-schedule";
import { defaultEventSettings } from "@/lib/event-settings";
import { validatePracticeEvent, type PracticeEvent } from "@/lib/practice-event";
import { makePlayers } from "./helpers";

/** Colors a player had, in the order their games are played. */
function colors(id: string, matches: RoundMatch[]) {
  return [...matches]
    .sort((a, b) => a.round - b.round)
    .filter((m) => m.whiteId === id || m.blackId === id)
    .map((m) => (m.whiteId === id ? "W" : "B"));
}

function longestRun(sequence: string[]) {
  let best = 0;
  let run = 0;
  sequence.forEach((color, i) => {
    run = color === sequence[i - 1] ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

describe("color sequence for every supported size", () => {
  for (let n = 2; n <= 128; n++) {
    it(`${n} players`, () => {
      const players = makePlayers(n);
      const matches = generateRoundRobin(players);
      expect(new Set(matches.map((m) => [m.whiteId, m.blackId].sort().join())).size).toBe(
        (n * (n - 1)) / 2,
      );
      expect(new Set(matches.map((m) => m.round)).size).toBe(roundsCount(n));
      for (const p of players) {
        const sequence = colors(p.id, matches);
        const whites = sequence.filter((c) => c === "W").length;
        expect(sequence).toHaveLength(n - 1);
        expect(Math.abs(2 * whites - sequence.length)).toBe(n % 2 ? 0 : 1);
        // Odd fields alternate strictly; even fields allow one repeat per player at most.
        expect(longestRun(sequence)).toBeLessThanOrEqual(n % 2 ? 1 : 2);
      }
      if (n % 2) expect(byesByRound(players, matches).size).toBe(n);
    });
  }
});

describe("schedules published before colors alternated", () => {
  const seat = (n: number): Player[] => makePlayers(n).map((p, i) => ({ ...p, id: `p${i + 1}` }));
  const shape = (m: RoundMatch) => [m.round, m.board, m.whiteId, m.blackId];

  it("reproduces the earlier schedule exactly", () => {
    expect(generateLegacyRoundRobin(seat(4)).map(shape)).toEqual([
      [1, 1, "p1", "p4"],
      [1, 2, "p2", "p3"],
      [2, 1, "p3", "p1"],
      [2, 2, "p4", "p2"],
      [3, 1, "p1", "p2"],
      [3, 2, "p3", "p4"],
    ]);
    expect(generateLegacyRoundRobin(seat(5)).map(shape)).toEqual([
      [1, 1, "p5", "p2"],
      [1, 2, "p3", "p4"],
      [2, 1, "p5", "p1"],
      [2, 2, "p2", "p3"],
      [3, 1, "p4", "p1"],
      [3, 2, "p3", "p5"],
      [4, 1, "p1", "p3"],
      [4, 2, "p2", "p4"],
      [5, 1, "p1", "p2"],
      [5, 2, "p4", "p5"],
    ]);
  });

  const practice = (players: Player[], matches: RoundMatch[]): PracticeEvent => ({
    id: "saved",
    name: "Saved event",
    venue: "",
    players,
    settings: defaultEventSettings(),
    published: true,
    audit: [],
    matches: matches.map((m) => ({ ...m, revision: 0 })) as PracticeEvent["matches"],
  });

  for (const n of [4, 5, 8, 9]) {
    it(`still loads a saved ${n}-player practice event`, () => {
      const players = makePlayers(n);
      const old = generateEventSchedule(players, defaultEventSettings(), generateLegacyRoundRobin);
      const current = generateEventSchedule(players, defaultEventSettings());
      expect(() => validatePracticeEvent(practice(players, old))).not.toThrow();
      expect(() => validatePracticeEvent(practice(players, current))).not.toThrow();
    });
  }

  it("still refuses a schedule that matches neither version", () => {
    const players = makePlayers(4);
    const schedule = generateEventSchedule(players, defaultEventSettings());
    const edited = schedule.map((m, i) =>
      i === 0 ? { ...m, whiteId: m.blackId, blackId: m.whiteId } : m,
    );
    expect(() => validatePracticeEvent(practice(players, edited))).toThrow(/does not match/);
  });
});
