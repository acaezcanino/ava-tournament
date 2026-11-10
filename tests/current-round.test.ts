import { describe, expect, it } from "vitest";
import { currentRound, generateRoundRobin } from "@/lib/tournament";
import { makePlayers } from "./helpers";

describe("currentRound", () => {
  const schedule = generateRoundRobin(makePlayers(4));

  it("is null for an empty schedule", () => {
    expect(currentRound([])).toBeNull();
  });

  it("is round 1 before any result", () => {
    expect(currentRound(schedule)).toBe(1);
  });

  it("stays on a round until every board in it has a result", () => {
    const partial = schedule.map((m, i) => (i === 0 ? { ...m, result: "1-0" as const } : m));
    expect(currentRound(partial)).toBe(1);
  });

  it("moves on once a round is finished", () => {
    const done = schedule.map((m) => (m.round === 1 ? { ...m, result: "1/2-1/2" as const } : m));
    expect(currentRound(done)).toBe(2);
  });

  it("returns to the earliest unfinished round if a later one was entered first", () => {
    const skipped = schedule.map((m) => (m.round === 2 ? { ...m, result: "0-1" as const } : m));
    expect(currentRound(skipped)).toBe(1);
  });

  it("counts forfeits as finished and is null when every game is done", () => {
    const done = schedule.map((m) => ({ ...m, result: "forfeit-white" as const }));
    expect(currentRound(done)).toBeNull();
  });
});
