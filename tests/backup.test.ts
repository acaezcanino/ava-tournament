import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { defaultEventSettings } from "@/lib/event-settings";
import { generateEventSchedule } from "@/lib/event-schedule";
import {
  recordPracticeResult,
  recoverPracticeEvent,
  startPracticeRound,
  validatePracticeEvent,
  type PracticeEvent,
} from "@/lib/practice-event";
import {
  exportBackup,
  importBackup,
  exportStandingsCsv,
  exportScheduleCsv,
  exportPgn,
} from "@/lib/event-export";
import { makePlayers } from "./helpers";

export function practiceFixture(): PracticeEvent {
  const players = makePlayers(8),
    settings = { ...defaultEventSettings(), poolCount: 2 };
  return {
    id: "test-event",
    name: "Local Test Event",
    venue: "Test room",
    players,
    settings,
    published: true,
    matches: generateEventSchedule(players, settings).map((m) => ({ ...m, revision: 0 })),
    audit: [],
  };
}
describe("recoverable practice events", () => {
  it("round-trips a corrected multi-pool event and its audit history", () => {
    let event = practiceFixture();
    const id = event.matches[0].id;
    event = recordPracticeResult(event, id, "1-0", "1. e4 e5");
    event = recordPracticeResult(event, id, "1/2-1/2", "1. e4 e5", "Players confirmed draw");
    const restored = importBackup(exportBackup(event));
    expect(restored).toEqual(event);
    expect(restored.audit[1].oldResult).toBe("1-0");
    expect(restored.matches[0].revision).toBe(2);
  });
  it("does not mutate the original event or change pairings during corrections", () => {
    const event = practiceFixture(),
      before = structuredClone(event);
    const saved = recordPracticeResult(event, event.matches[0].id, "1-0", "");
    expect(event).toEqual(before);
    expect(saved.matches.map((m) => [m.id, m.whiteId, m.blackId, m.round, m.board])).toEqual(
      event.matches.map((m) => [m.id, m.whiteId, m.blackId, m.round, m.board]),
    );
    expect(() => recordPracticeResult(saved, saved.matches[0].id, "0-1", "", "x")).toThrow();
  });
  it("rejects duplicate IDs, manipulated schedules, illegal PGN and unsupported formats", () => {
    const event = practiceFixture();
    const duplicate = structuredClone(event);
    duplicate.players[1].id = duplicate.players[0].id;
    expect(() => validatePracticeEvent(duplicate)).toThrow();
    const manipulated = structuredClone(event);
    manipulated.matches[0].blackId = manipulated.matches[0].whiteId;
    expect(() => validatePracticeEvent(manipulated)).toThrow(/schedule/);
    const illegal = structuredClone(event);
    illegal.matches[0].result = "1-0";
    illegal.matches[0].pgn = "1. e5";
    expect(() => validatePracticeEvent(illegal)).toThrow();
    expect(() => importBackup('{"version":99}')).toThrow();
    expect(() => importBackup(" ".repeat(5 * 1024 * 1024 + 1))).toThrow(/5 MB/);
  });
  it("upgrades historical browser data without replacing player or match IDs", () => {
    const event = practiceFixture();
    const { id, audit, settings, ...old } = event;
    void id;
    void audit;
    void settings;
    // Historical events without settings are single-pool events.
    old.matches = generateEventSchedule(old.players, defaultEventSettings()).map((m) => ({
      ...m,
      revision: 0,
    }));
    const restored = recoverPracticeEvent(JSON.stringify(old));
    expect(restored.id).toBe("legacy-practice");
    expect(restored.settings.poolCount).toBe(1);
    expect(restored.players).toEqual(old.players);
    expect(restored.matches).toEqual(old.matches);
  });
});
describe("event exports", () => {
  it("escapes spreadsheet formulas, quotes and participant commas", () => {
    const event = practiceFixture();
    event.players[0].name = '=HYPERLINK("bad"), person';
    const csv = exportStandingsCsv(event);
    expect(csv).toContain('"\'=HYPERLINK(""bad""), person"');
    expect(exportScheduleCsv(event)).toContain('"\'=HYPERLINK(""bad""), person"');
  });
  it("writes legal PGN with the chosen manual outcome", () => {
    const event = practiceFixture(),
      saved = recordPracticeResult(event, event.matches[0].id, "1/2-1/2", "1. e4 e5");
    const pgn = exportPgn(saved),
      game = new Chess();
    game.loadPgn(pgn);
    expect(game.getHeaders().Result).toBe("1/2-1/2");
    expect(game.history()).toEqual(["e4", "e5"]);
  });
});

describe("starting a practice round", () => {
  it("stamps every open game of the round across pools and logs activity", () => {
    const event = practiceFixture(),
      next = startPracticeRound(event, 1);
    const r1 = next.matches.filter((m) => m.round === 1);
    expect(r1.length).toBeGreaterThan(1);
    expect(r1.every((m) => m.startedAt)).toBe(true);
    expect(next.matches.filter((m) => m.round > 1).every((m) => !m.startedAt)).toBe(true);
    expect(next.activity?.at(-1)).toMatchObject({
      action: "round_started",
      description: "Round 1 started.",
    });
    expect(validatePracticeEvent(JSON.parse(JSON.stringify(next)))).toEqual(next);
    expect(next.matches.map((m) => m.result)).toEqual(event.matches.map((m) => m.result));
  });
  it("refuses repeats, out-of-order, unknown, unpublished and cancelled starts", () => {
    const event = practiceFixture();
    expect(() => startPracticeRound(event, 2)).toThrow(/Start round 1 first/);
    expect(() => startPracticeRound(event, 99)).toThrow(/not found/);
    const started = startPracticeRound(event, 1);
    expect(() => startPracticeRound(started, 1)).toThrow(/already started/);
    expect(startPracticeRound(started, 2).matches.some((m) => m.round === 2 && m.startedAt)).toBe(
      true,
    );
    expect(() => startPracticeRound({ ...event, published: false, matches: [] }, 1)).toThrow(
      /Publish/,
    );
    expect(() =>
      startPracticeRound({ ...event, cancelled: true, cancelReason: "Venue closed" }, 1),
    ).toThrow(/cancelled/);
  });
  it("loads old backups that have no start times", () => {
    const event = practiceFixture();
    expect(event.matches.every((m) => m.startedAt === undefined)).toBe(true);
    expect(importBackup(exportBackup(event)).matches).toEqual(event.matches);
  });
});
