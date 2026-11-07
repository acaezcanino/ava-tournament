// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { VenueBoard, type VenueEvent } from "@/components/VenueDisplay";
import { generateEventSchedule } from "@/lib/event-schedule";
import { defaultEventSettings } from "@/lib/event-settings";
import { makePlayers } from "./helpers";

function fixture(count: number, startRound?: number): VenueEvent {
  const players = makePlayers(count);
  const settings = { ...defaultEventSettings(), capacity: Math.max(16, count) };
  const matches = generateEventSchedule(players, settings).map((m) =>
    m.round === startRound ? { ...m, startedAt: "2026-11-06T19:00:00.000Z" } : m,
  );
  return { name: "Club Championship", status: "active", players, matches, settings };
}

const show = (event: VenueEvent, preview = false) =>
  render(createElement(VenueBoard, { event, preview, exitHref: "/" }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("always labels preview data and never labels a live event", () => {
  const view = show(fixture(4, 1), true);
  expect(screen.getByText("Practice preview, not a live event")).toBeTruthy();
  view.unmount();
  show(fixture(4, 1));
  expect(screen.queryByText("Practice preview, not a live event")).toBeNull();
});

it("shows playing boards with the next round beside them", () => {
  show(fixture(4, 1));
  expect(screen.getByRole("heading", { name: "Round 1 in progress" })).toBeTruthy();
  expect(screen.getAllByText("Playing")).toHaveLength(2);
  expect(screen.getByRole("heading", { name: "Up next: round 2" })).toBeTruthy();
});

it("fills the wall with the next pairings between rounds", () => {
  show(fixture(4));
  expect(screen.getByRole("heading", { name: "Round 1 is about to start" })).toBeTruthy();
  expect(screen.getAllByRole("article")).toHaveLength(2);
  expect(screen.queryByText("Playing")).toBeNull();
});

it("rotates through pages when there are more boards than fit", () => {
  vi.useFakeTimers();
  show(fixture(30, 1));
  expect(screen.getAllByRole("article")).toHaveLength(12);
  expect(screen.getByText(/Page 1 of 2/)).toBeTruthy();
  act(() => {
    vi.advanceTimersByTime(12000);
  });
  expect(screen.getAllByRole("article")).toHaveLength(3);
  expect(screen.getByText(/Page 2 of 2/)).toBeTruthy();
});

it("fills the screen with final standings and flags tiebreaks as provisional", () => {
  const event = fixture(4);
  show({ ...event, matches: event.matches.map((m) => ({ ...m, result: "1-0" as const })) });
  expect(screen.getByRole("heading", { name: "Final standings" })).toBeTruthy();
  expect(screen.getByText(/Tiebreaks are provisional/)).toBeTruthy();
  expect(screen.queryAllByRole("article")).toHaveLength(0);
});

it("replaces the boards with a clear message when the event is cancelled", () => {
  show({ ...fixture(4, 1), status: "cancelled" });
  expect(screen.getByRole("heading", { name: "This event has been cancelled" })).toBeTruthy();
  expect(screen.queryAllByRole("article")).toHaveLength(0);
});
