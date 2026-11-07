// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
const navigation = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
import { DemoAdminDashboard } from "@/components/DemoAdminDashboard";
import { AdminConsole } from "@/components/AdminConsole";
import { PracticeHistory } from "@/components/PracticeHistory";
import { TournamentView } from "@/components/TournamentView";
import { defaultEventSettings } from "@/lib/event-settings";
import { generateEventSchedule } from "@/lib/event-schedule";
import {
  cancelPracticeEvent,
  recordPracticeResult,
  type PracticeEvent,
} from "@/lib/practice-event";
import { readPracticeArchive } from "@/lib/practice-archive";
import { makePlayers } from "./helpers";

const key = "chess-round-demo-organizer-v1";
function fixture(published = false): PracticeEvent {
  const players = makePlayers(4),
    settings = defaultEventSettings();
  return {
    id: "ui-lifecycle",
    name: "Lifecycle UI Event",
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
const publicData = (event: PracticeEvent, status: string) => ({
  ...event,
  status,
  demo: false,
  startsAt: null,
});
beforeEach(() => {
  localStorage.clear();
  navigation.refresh.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("edits a roster, cancels with review, starts another practice and restores the archived event", async () => {
  const user = userEvent.setup(),
    event = fixture();
  localStorage.setItem(key, JSON.stringify(event));
  render(createElement(DemoAdminDashboard));
  fireEvent.change(await screen.findByLabelText("Corrected player name"), {
    target: { value: "Corrected UI Name" },
  });
  fireEvent.change(screen.getByLabelText("Corrected seed rating"), { target: { value: "1550" } });
  await user.click(screen.getByRole("button", { name: "Save player changes" }));
  expect(JSON.parse(localStorage.getItem(key)!).players[0]).toEqual({
    ...event.players[0],
    name: "Corrected UI Name",
    rating: 1550,
  });
  await user.click(screen.getByRole("button", { name: "Cancel event" }));
  fireEvent.change(screen.getByLabelText("Reason for cancellation"), {
    target: { value: "Venue unavailable" },
  });
  await user.click(screen.getByRole("button", { name: "Review cancellation" }));
  expect(JSON.parse(localStorage.getItem(key)!).cancelled).toBeUndefined();
  await user.click(screen.getByRole("button", { name: "Confirm event cancellation" }));
  const cancelled = JSON.parse(localStorage.getItem(key)!);
  expect(cancelled.cancelReason).toBe("Venue unavailable");
  expect(screen.queryByRole("button", { name: "Add player" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Save player changes" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Start another practice event" }));
  expect(localStorage.getItem(key)).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "Save to history and start new" }));
  expect(localStorage.getItem(key)).toBeNull();
  expect(readPracticeArchive(localStorage)[0].event).toEqual(cancelled);
  expect(screen.getByLabelText("Event name")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Review archived event" }));
  await user.click(screen.getByRole("button", { name: "Confirm restore archived event" }));
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(cancelled);
});
it("keeps result history visible and removes all result controls after cancellation", async () => {
  let event = fixture(true);
  event = recordPracticeResult(event, event.matches[0].id, "1-0", "");
  event = cancelPracticeEvent(event, "Venue unavailable");
  localStorage.setItem(key, JSON.stringify(event));
  render(createElement(DemoAdminDashboard));
  expect(await screen.findByRole("heading", { name: "Result history" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Enter match result" })).toBeNull();
  expect(screen.queryByLabelText("Corrected outcome")).toBeNull();
  expect(screen.getByRole("button", { name: "Start another practice event" })).toBeTruthy();
});
it("does not clear the current event when history storage fails", async () => {
  const user = userEvent.setup(),
    event = cancelPracticeEvent(fixture(), "Venue unavailable"),
    onStartNew = vi.fn();
  render(createElement(PracticeHistory, { event, onStartNew, onRestore: vi.fn() }));
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("Storage full");
  });
  await user.click(screen.getByRole("button", { name: "Start another practice event" }));
  await user.click(screen.getByRole("button", { name: "Save to history and start new" }));
  expect(onStartNew).not.toHaveBeenCalled();
  expect(screen.getByText(/current event was not cleared/)).toBeTruthy();
});
it("sends only event-scoped player changes through the live console", async () => {
  const user = userEvent.setup(),
    fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ message: "Saved" }), { status: 200 }),
    );
  vi.stubGlobal("fetch", fetchMock);
  render(createElement(AdminConsole, { initial: publicData(fixture(), "registration") }));
  fireEvent.change(screen.getByLabelText("Corrected player name"), {
    target: { value: "Live correction" },
  });
  await user.click(screen.getByRole("button", { name: "Save player changes" }));
  expect(fetchMock).toHaveBeenCalledWith(
    `/api/admin/tournaments/ui-lifecycle/players/${fixture().players[0].id}`,
    expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ name: "Live correction", rating: fixture().players[0].rating }),
    }),
  );
  expect(navigation.refresh).toHaveBeenCalledOnce();
});
it("offers the next live event after closure and keeps the previous record available", async () => {
  const user = userEvent.setup();
  render(
    createElement(AdminConsole, {
      initial: publicData(cancelPracticeEvent(fixture(), "Venue unavailable"), "cancelled"),
    }),
  );
  expect(screen.queryByLabelText("Corrected player name")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Create next event" }));
  expect(screen.getByLabelText("Event name")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Back to previous event" }));
  expect(screen.getByRole("heading", { name: "Lifecycle UI Event" })).toBeTruthy();
});
it("marks public cancellation clearly and hides upcoming opponents and result simulation", () => {
  const event = fixture(true);
  render(
    createElement(TournamentView, { initial: { ...publicData(event, "cancelled"), demo: true } }),
  );
  expect(screen.getByText("This event has been cancelled.")).toBeTruthy();
  expect(screen.getByText("Event cancelled")).toBeTruthy();
  expect(screen.queryByText(/You play/)).toBeNull();
  expect(screen.queryByRole("button", { name: /White wins|Black wins|Draw/ })).toBeNull();
  expect(screen.queryByText("Pool complete.")).toBeNull();
});
