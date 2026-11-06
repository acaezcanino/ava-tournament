import { describe, expect, it } from "vitest";
import {
  isValidResult,
  nextOpponent,
  RESULT_LABELS,
  standings,
  type Result,
} from "@/lib/tournament";
import { game, named } from "./helpers";

const row = (rows: ReturnType<typeof standings>, id: string) =>
  rows.find((r) => r.player.id === id)!;

describe("points per result type", () => {
  const players = named("A", "B");
  const cases: [Exclude<Result, null>, number, number][] = [
    ["1-0", 1, 0],
    ["0-1", 0, 1],
    ["1/2-1/2", 0.5, 0.5],
    ["forfeit-white", 1, 0],
    ["forfeit-black", 0, 1],
  ];
  for (const [result, a, b] of cases) {
    it(`${result} gives White ${a} and Black ${b}`, () => {
      const rows = standings(players, [game("A", "B", result)]);
      expect(row(rows, "A").points).toBe(a);
      expect(row(rows, "B").points).toBe(b);
      expect(row(rows, "A").played).toBe(1);
    });
  }

  it("counts forfeits as wins and losses", () => {
    const rows = standings(players, [game("A", "B", "forfeit-black")]);
    expect(row(rows, "B")).toMatchObject({ wins: 1, losses: 0 });
    expect(row(rows, "A")).toMatchObject({ wins: 0, losses: 1 });
  });

  it("counts draws for both players", () => {
    const rows = standings(players, [game("A", "B", "1/2-1/2")]);
    expect(row(rows, "A")).toMatchObject({ draws: 1, wins: 0, losses: 0 });
    expect(row(rows, "B")).toMatchObject({ draws: 1, wins: 0, losses: 0 });
  });
});

describe("Sonneborn–Berger", () => {
  it("matches a hand-computed 3-player example", () => {
    // A beats B, B draws C, C beats A.
    // Points: A 1, B 0.5, C 1.5.
    // SB: A = B's 0.5 = 0.5; B = half of C's 1.5 = 0.75; C = A's 1 + half of B's 0.5 = 1.25.
    const rows = standings(named("A", "B", "C"), [
      game("A", "B", "1-0", 1),
      game("B", "C", "1/2-1/2", 2),
      game("C", "A", "1-0", 3),
    ]);
    expect(rows.map((r) => r.player.id)).toEqual(["C", "A", "B"]);
    expect(row(rows, "A")).toMatchObject({ points: 1, sb: 0.5 });
    expect(row(rows, "B")).toMatchObject({ points: 0.5, sb: 0.75 });
    expect(row(rows, "C")).toMatchObject({ points: 1.5, sb: 1.25 });
  });

  it("excludes forfeits from SB for both sides", () => {
    const rows = standings(named("A", "B", "C"), [
      game("A", "B", "forfeit-white", 1),
      game("B", "C", "1-0", 2),
    ]);
    expect(row(rows, "A")).toMatchObject({ points: 1, sb: 0 });
    // B beat C (0 points) so SB 0; C lost.
    expect(row(rows, "B")).toMatchObject({ points: 1, sb: 0 });
  });

  it("uses final points, including games played after the beaten opponent's win", () => {
    // A beats B; later B beats C and D. B ends with 2, so A's SB credit is 2, not 0.
    const rows = standings(named("A", "B", "C", "D"), [
      game("A", "B", "1-0", 1),
      game("B", "C", "1-0", 2),
      game("B", "D", "1-0", 3),
    ]);
    expect(row(rows, "A").sb).toBe(2);
  });
});

describe("ordering and places", () => {
  it("ranks by points, then SB, then wins", () => {
    // A and B both 1 point. A has the higher SB (beat C who has 1... see below).
    const players = named("A", "B", "C", "D", "E");
    const rows = standings(players, [
      game("A", "C", "1-0"), // A 1
      game("B", "D", "1-0"), // B 1
      game("C", "E", "1-0"), // C 1 -> A's SB 1
      game("D", "E", "1/2-1/2"), // D 0.5, E 0.5 -> B's SB 0.5
    ]);
    expect(row(rows, "A")).toMatchObject({ points: 1, sb: 1 });
    expect(row(rows, "B")).toMatchObject({ points: 1, sb: 0.5 });
    expect(rows[0].player.id).toBe("A");
    expect(rows.map((r) => r.player.id).indexOf("A")).toBeLessThan(
      rows.map((r) => r.player.id).indexOf("B"),
    );
    // Points are non-increasing down the table.
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i - 1].points).toBeGreaterThanOrEqual(rows[i].points);
    }
  });

  it("breaks equal points and SB by wins, before falling back to name", () => {
    // Zed: beats P (who finishes on 1 point), loses to Q -> 1 point, SB 1, 1 win.
    // Aaron: draws R and S (each finishing on 1 point) -> 1 point, SB 1, 0 wins.
    const players = named("Zed", "Aaron", "P", "Q", "R", "S", "T");
    const rows = standings(players, [
      game("Zed", "P", "1-0"),
      game("Q", "Zed", "1-0"),
      game("P", "Q", "1-0"),
      game("Aaron", "R", "1/2-1/2"),
      game("S", "Aaron", "1/2-1/2"),
      game("R", "T", "1/2-1/2"),
      game("S", "T", "1/2-1/2"),
    ]);
    const zed = row(rows, "Zed");
    const aaron = row(rows, "Aaron");
    expect(zed).toMatchObject({ points: 1, sb: 1, wins: 1 });
    expect(aaron).toMatchObject({ points: 1, sb: 1, wins: 0 });
    expect(rows.indexOf(zed)).toBeLessThan(rows.indexOf(aaron));
    expect(zed.place).toBeLessThan(aaron.place);
  });

  it("shares a place for fully tied players and skips the next place", () => {
    const rows = standings(named("A", "B", "C", "D"), [
      game("A", "B", "1/2-1/2"),
      game("C", "D", "1/2-1/2"),
    ]);
    expect(rows.map((r) => r.place)).toEqual([1, 1, 1, 1]);

    const rows2 = standings(named("A", "B", "C", "D"), [
      game("A", "B", "1-0"),
      game("C", "D", "1-0"),
    ]);
    // A and C each 1 point with SB 0 and 1 win: tied for 1st; B and D tied for 3rd.
    expect(rows2.map((r) => r.place)).toEqual([1, 1, 3, 3]);
  });

  it("lists players with no games at the bottom with zeros", () => {
    const rows = standings(named("A", "B", "C"), [game("A", "B", "1-0")]);
    expect(rows.at(-1)!.player.id).toBe("C");
    const c = row(rows, "C");
    expect(c).toMatchObject({ played: 0, wins: 0, draws: 0, losses: 0, points: 0, sb: 0 });
  });

  it("returns every player even with no matches, all sharing place 1", () => {
    const rows = standings(named("A", "B", "C"), []);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.place === 1)).toBe(true);
  });
});

describe("robustness", () => {
  it("ignores unfinished matches", () => {
    const rows = standings(named("A", "B"), [game("A", "B", null)]);
    expect(row(rows, "A").played).toBe(0);
  });

  it("ignores matches that reference unknown players", () => {
    const rows = standings(named("A", "B"), [game("A", "ghost", "1-0"), game("ghost", "B", "0-1")]);
    expect(rows.map((r) => [r.points, r.played])).toEqual([
      [0, 0],
      [0, 0],
    ]);
  });

  it("does not mutate its inputs", () => {
    const players = named("A", "B");
    const matches = [game("A", "B", "1-0")];
    const copy = JSON.stringify([players, matches]);
    standings(players, matches);
    expect(JSON.stringify([players, matches])).toBe(copy);
  });
});

describe("nextOpponent", () => {
  const players = named("A", "B", "C");
  it("skips finished games and returns the earliest pending one", () => {
    const matches = [
      game("A", "B", "1-0", 1, 1),
      game("C", "A", null, 3, 1),
      game("B", "A", null, 2, 1),
    ];
    const next = nextOpponent("A", matches, players);
    expect(next?.match.round).toBe(2);
    expect(next?.opponent.id).toBe("B");
  });

  it("returns null when the player has no pending games", () => {
    const matches = [game("A", "B", "1-0"), game("A", "C", "1/2-1/2", 2)];
    expect(nextOpponent("A", matches, players)).toBeNull();
  });

  it("returns null when the opponent is unknown", () => {
    expect(nextOpponent("A", [game("A", "ghost", null)], players)).toBeNull();
  });
});

describe("result helpers", () => {
  it("labels every result", () => {
    expect(RESULT_LABELS).toEqual({
      "1-0": "1–0",
      "0-1": "0–1",
      "1/2-1/2": "½–½",
      "forfeit-white": "1–0 (forfeit)",
      "forfeit-black": "0–1 (forfeit)",
    });
  });

  it("validates results", () => {
    for (const r of Object.keys(RESULT_LABELS)) expect(isValidResult(r)).toBe(true);
    for (const bad of [null, undefined, "", "1-1", "toString", "__proto__", 1, {}]) {
      expect(isValidResult(bad)).toBe(false);
    }
  });
});
