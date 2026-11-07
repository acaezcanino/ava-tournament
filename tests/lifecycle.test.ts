import { expect, it, vi } from "vitest";
import { defaultEventSettings } from "@/lib/event-settings";
import { generateEventSchedule } from "@/lib/event-schedule";
import {
  cancelPracticeEvent,
  editPracticePlayer,
  practiceStatus,
  recordPracticeResult,
  validatePracticeEvent,
  type PracticeEvent,
} from "@/lib/practice-event";
import { archivePracticeEvent, readPracticeArchive } from "@/lib/practice-archive";
import { entryPlayer } from "@/lib/participants";
import { exportBackup, importBackup } from "@/lib/event-export";
import { makePlayers } from "./helpers";

function fixture(published = false): PracticeEvent {
  const players = makePlayers(4),
    settings = defaultEventSettings();
  return {
    id: "lifecycle",
    name: "Lifecycle Event",
    venue: "Club",
    players,
    settings,
    published,
    matches: published
      ? generateEventSchedule(players, settings).map((m) => ({ ...m, revision: 0 }))
      : [],
    audit: [],
  };
}
it("corrects player details without mutating IDs, settings, or the original event", () => {
  const event = fixture(),
    before = structuredClone(event);
  const next = editPracticePlayer(event, event.players[0].id, {
    name: " Corrected Name ",
    rating: 1600,
  });
  expect(event).toEqual(before);
  expect(next.players[0]).toEqual({ ...event.players[0], name: "Corrected Name", rating: 1600 });
  expect(next.settings).toEqual(event.settings);
  expect(next.activity?.[0].description).toContain(event.players[0].name);
  expect(importBackup(exportBackup(next))).toEqual(next);
});
it("rejects missing players, invalid ratings, and edits to published or cancelled rosters", () => {
  const event = fixture();
  for (const rating of [-1, 4001, 1200.5])
    expect(() =>
      editPracticePlayer(event, event.players[0].id, { name: "Valid name", rating }),
    ).toThrow();
  expect(() => editPracticePlayer(event, "missing", { name: "Valid name", rating: null })).toThrow(
    /not found/,
  );
  expect(() =>
    editPracticePlayer(fixture(true), event.players[0].id, { name: "Valid name", rating: null }),
  ).toThrow(/locked/);
  expect(() =>
    editPracticePlayer(cancelPracticeEvent(event, "Venue unavailable"), event.players[0].id, {
      name: "Valid name",
      rating: null,
    }),
  ).toThrow(/locked/);
});
it("cancels a partially played event while keeping results and blocking corrections", () => {
  let event = fixture(true);
  event = recordPracticeResult(event, event.matches[0].id, "1-0", "");
  const cancelled = cancelPracticeEvent(event, " Venue unavailable ");
  expect(practiceStatus(event)).toBe("active");
  expect(practiceStatus(cancelled)).toBe("cancelled");
  expect(cancelled.matches).toEqual(event.matches);
  expect(cancelled.audit).toEqual(event.audit);
  expect(cancelled.players).toEqual(event.players);
  expect(importBackup(exportBackup(cancelled))).toEqual(cancelled);
  expect(() =>
    recordPracticeResult(cancelled, event.matches[0].id, "0-1", "", "Changed decision"),
  ).toThrow(/read-only/);
  expect(() => recordPracticeResult(cancelled, event.matches[1].id, "1-0", "")).toThrow(
    /read-only/,
  );
  expect(() => cancelPracticeEvent(cancelled, "Another reason")).toThrow(/Only an open/);
  expect(() => validatePracticeEvent({ ...cancelled, cancelReason: undefined })).toThrow(/reason/);
});
it("does not cancel completed events or accept empty reasons", () => {
  let event = fixture(true);
  for (const match of event.matches) event = recordPracticeResult(event, match.id, "1/2-1/2", "");
  expect(practiceStatus(event)).toBe("completed");
  expect(() => cancelPracticeEvent(event, "Venue unavailable")).toThrow(/Only an open/);
  expect(() => cancelPracticeEvent(fixture(), " ")).toThrow(/5–500/);
});
it("preserves each archived snapshot and refuses to overwrite malformed history", () => {
  let raw: string | null = null;
  const storage = {
    getItem: () => raw,
    setItem: (_key: string, value: string) => {
      raw = value;
    },
  };
  const event = cancelPracticeEvent(fixture(), "Venue unavailable");
  archivePracticeEvent(storage, event);
  event.name = "Changed after archival";
  expect(readPracticeArchive(storage)[0].event.name).toBe("Lifecycle Event");
  archivePracticeEvent(storage, event);
  expect(readPracticeArchive(storage)).toHaveLength(2);
  raw = "corrupt history";
  expect(() => archivePracticeEvent(storage, event)).toThrow();
  expect(raw).toBe("corrupt history");
});
it("surfaces quota failures rather than reporting a successful archive", () => {
  const setItem = vi.fn(() => {
    throw new Error("Storage full");
  });
  expect(() => archivePracticeEvent({ getItem: () => null, setItem }, fixture())).toThrow(
    /Storage full/,
  );
  expect(setItem).toHaveBeenCalledOnce();
});
it("uses event snapshots for object and array joins without exposing identity fields", () => {
  const player = { ...makePlayers(1)[0], clerk_user_id: "private-id" };
  for (const players of [player, [player]]) {
    expect(
      entryPlayer({ players, player_snapshot: { name: "Historical Name", rating: null } }),
    ).toEqual({ id: player.id, name: "Historical Name", rating: null });
    expect(entryPlayer({ players, player_snapshot: {} })).toEqual({
      id: player.id,
      name: player.name,
      rating: player.rating,
    });
  }
  expect(entryPlayer({ players: null })).toBeNull();
  expect(() =>
    entryPlayer({ players: player, player_snapshot: { name: "Invalid", rating: 9000 } }),
  ).toThrow();
});
