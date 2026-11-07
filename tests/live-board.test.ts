import { describe, expect, it } from "vitest";
import { boardStatus, liveSnapshot, playerBoard } from "@/lib/live-board";
import type { RoundMatch } from "@/lib/tournament";
import { makePlayers } from "./helpers";

const T = "2026-01-01T10:00:00.000Z";
let n = 0;
const m = (
  round: number,
  board: number,
  w: string,
  b: string,
  o: Partial<RoundMatch> = {},
): RoundMatch => ({
  id: `lb${n++}`,
  round,
  board,
  whiteId: w,
  blackId: b,
  result: null,
  pgn: null,
  ...o,
});
const players = makePlayers(4);
const base = () => [
  m(1, 1, "p0", "p1"),
  m(1, 2, "p2", "p3"),
  m(2, 1, "p0", "p2"),
  m(2, 2, "p1", "p3"),
];

describe("live board phases", () => {
  it("unpublished without matches", () => {
    const s = liveSnapshot(players, []);
    expect(s).toMatchObject({ phase: "unpublished", nextRound: null, currentRound: null });
  });
  it("ready: nothing started, round 1 is next", () => {
    const s = liveSnapshot(players, base());
    expect(s).toMatchObject({ phase: "ready", nextRound: 1, currentRound: 1 });
    expect(s.upNext).toHaveLength(2);
    expect(s.rounds.map((r) => r.state)).toEqual(["next", "later"]);
  });
  it("playing: started games are in play, finished ones listed", () => {
    const ms = base();
    ms[0] = { ...ms[0], startedAt: T, result: "1-0" };
    ms[1] = { ...ms[1], startedAt: T };
    const s = liveSnapshot(players, ms);
    expect(s.phase).toBe("playing");
    expect(s.playing.map((b) => b.match.id)).toEqual([ms[1].id]);
    expect(s.finished.map((b) => b.match.id)).toEqual([ms[0].id]);
    expect(s.nextRound).toBe(2);
    expect(s.rounds[0]).toMatchObject({ state: "live", finished: 1, playing: 1 });
  });
  it("between: results in, next round not started", () => {
    const ms = base();
    ms[0] = { ...ms[0], startedAt: T, result: "1-0" };
    ms[1] = { ...ms[1], startedAt: T, result: "0-1" };
    const s = liveSnapshot(players, ms);
    expect(s).toMatchObject({ phase: "between", nextRound: 2, currentRound: 2 });
    expect(s.rounds.map((r) => r.state)).toEqual(["done", "next"]);
  });
  it("complete: every game finished", () => {
    const s = liveSnapshot(
      players,
      base().map((x) => ({ ...x, result: "1/2-1/2" as const })),
    );
    expect(s).toMatchObject({ phase: "complete", nextRound: null, finishedGames: 4 });
  });
});

describe("rounds, pools and byes", () => {
  it("one start covers every pool; nextRound is the earliest unstarted", () => {
    const ms = [
      m(1, 1, "p0", "p1", { pool: 1, startedAt: T }),
      m(1, 1, "p2", "p3", { pool: 2, startedAt: T }),
      m(2, 1, "p0", "p2", { pool: 1 }),
      m(2, 1, "p1", "p3", { pool: 2 }),
    ];
    const s = liveSnapshot(players, ms);
    expect(s.playing).toHaveLength(2);
    expect(s.nextRound).toBe(2);
    expect(s.upNext).toHaveLength(2);
  });
  it("lets rounds overlap: a late round 1 game and round 2 both playing", () => {
    const ms = base();
    ms[0] = { ...ms[0], startedAt: T };
    ms[1] = { ...ms[1], startedAt: T, result: "1-0" };
    ms[2] = { ...ms[2], startedAt: T };
    ms[3] = { ...ms[3], startedAt: T };
    const s = liveSnapshot(players, ms);
    expect(s.playing.map((b) => b.match.round)).toEqual([1, 2, 2]);
    expect(s.currentRound).toBe(2);
    expect(s.nextRound).toBeNull();
  });
  it("reports players sitting out a round and ignores pools with fewer rounds", () => {
    const five = makePlayers(5);
    const ms = [
      m(1, 1, "p0", "p1", { startedAt: T }),
      m(1, 2, "p2", "p3", { startedAt: T }),
      m(2, 1, "p0", "p2"),
      m(2, 2, "p1", "p4"),
    ];
    const s = liveSnapshot(five, ms);
    expect(s.currentByes.map((p) => p.id)).toEqual(["p4"]);
    expect(s.upNextByes.map((p) => p.id)).toEqual(["p3"]);

    // Pool 2 has only round 1; its players are not "sitting out" round 2.
    const pooled = [
      m(1, 1, "p0", "p1", { pool: 1, result: "1-0", startedAt: T }),
      m(1, 1, "p2", "p3", { pool: 2, result: "1-0", startedAt: T }),
      m(2, 1, "p0", "p4", { pool: 1 }),
    ];
    const t = liveSnapshot(five, pooled);
    expect(t.nextRound).toBe(2);
    expect(t.upNextByes.map((p) => p.id)).toEqual(["p1"]);
  });
});

describe("playerBoard", () => {
  it("finds the game in play, else the next one, else nothing", () => {
    const ms = base();
    ms[0] = { ...ms[0], startedAt: T };
    const s = liveSnapshot(players, ms);
    expect(playerBoard("p0", s)?.status).toBe("playing");
    expect(playerBoard("p2", s)?.match.round).toBe(1);
    const done = liveSnapshot(
      players,
      base().map((x) => ({ ...x, result: "1-0" as const })),
    );
    expect(playerBoard("p0", done)).toBeNull();
    expect(boardStatus(ms[2])).toBe("waiting");
  });
});
