// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
const navigation = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
import { DemoAdminDashboard } from "@/components/DemoAdminDashboard";
import { ResultEntry } from "@/components/ResultEntry";
import { TournamentView } from "@/components/TournamentView";
import { PracticeBackup } from "@/components/PracticeBackup";
import { exportBackup } from "@/lib/event-export";
import { defaultEventSettings } from "@/lib/event-settings";
import { generateEventSchedule } from "@/lib/event-schedule";
import { standings } from "@/lib/tournament";
import { makePlayers } from "./helpers";

beforeEach(() => {
  window.localStorage.clear();
  navigation.refresh.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("runs a complete two-pool event locally, corrects a result and restores it on remount", async () => {
  const user = userEvent.setup();
  const view = render(createElement(DemoAdminDashboard));
  fireEvent.change(screen.getByLabelText("Event name"), { target: { value: "Keyless QA Event" } });
  fireEvent.change(screen.getByLabelText("Maximum players"), { target: { value: "8" } });
  fireEvent.change(screen.getByLabelText("Number of pools"), { target: { value: "2" } });
  await user.click(screen.getByRole("button", { name: "Save event settings" }));
  for (let i = 0; i < 8; i++) {
    fireEvent.change(screen.getByLabelText("Player name"), { target: { value: `QA Player ${i}` } });
    await user.click(screen.getByRole("button", { name: "Add player" }));
  }
  expect(screen.getByText(/Schedule preview: 12 games/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Generate all round-robin pairings" }));
  await user.click(screen.getByRole("button", { name: "Confirm publish schedule" }));
  const key = "chess-round-demo-organizer-v1";
  const pairings = JSON.parse(localStorage.getItem(key)!).matches.map((m: { id: string }) => m.id);
  for (let i = 0; i < 12; i++) {
    await user.selectOptions(screen.getByLabelText("Official game outcome"), "1/2-1/2");
    await user.click(screen.getByRole("button", { name: "Review result" }));
    await user.click(screen.getByRole("button", { name: "Save practice result" }));
  }
  expect(screen.getByRole("heading", { name: "All games complete" })).toBeTruthy();
  await user.selectOptions(screen.getByLabelText("Corrected outcome"), "1-0");
  fireEvent.change(screen.getByLabelText("Reason for correction"), {
    target: { value: "Checked physical score sheet" },
  });
  await user.click(screen.getByRole("button", { name: "Review correction" }));
  await user.click(screen.getByRole("button", { name: "Confirm correction" }));
  const saved = JSON.parse(localStorage.getItem(key)!);
  expect(saved.audit).toHaveLength(13);
  expect(saved.audit[12].oldResult).toBe("1/2-1/2");
  expect(saved.matches.map((m: { id: string }) => m.id)).toEqual(pairings);
  expect(standings(saved.players, saved.matches).some((row) => row.points === 2)).toBe(true);
  view.unmount();
  render(createElement(DemoAdminDashboard));
  expect(await screen.findByText("Keyless QA Event")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "All games complete" })).toBeTruthy();
}, 30000);

it("recovers unfinished moves and retains drafts when a save fails", async () => {
  const user = userEvent.setup(),
    players = makePlayers(2),
    matches = generateEventSchedule(players, defaultEventSettings()),
    submit = vi.fn(async () => false);
  const props = {
    players,
    openMatches: matches,
    draftScope: "draft-ui-test",
    confirmMessage: "Check result",
    submitLabel: "Save test result",
    onSubmit: submit,
  };
  const view = render(createElement(ResultEntry, props));
  fireEvent.change(await screen.findByLabelText("Import or edit PGN"), {
    target: { value: "1. e4 e5" },
  });
  view.unmount();
  render(createElement(ResultEntry, props));
  expect(((await screen.findByLabelText("Import or edit PGN")) as HTMLTextAreaElement).value).toBe(
    "1. e4 e5",
  );
  await user.click(screen.getByRole("button", { name: "Review result" }));
  await user.click(screen.getByRole("button", { name: "Save test result" }));
  expect(submit).toHaveBeenCalledWith(matches[0].id, "1-0", "1. e4 e5");
  expect(localStorage.getItem(`ava:result-draft:draft-ui-test:${matches[0].id}`)).toContain(
    "1. e4 e5",
  );
});

it("rejects illegal moves before submitting an official result", async () => {
  const user = userEvent.setup(),
    players = makePlayers(2),
    submit = vi.fn();
  render(
    createElement(ResultEntry, {
      players,
      openMatches: generateEventSchedule(players, defaultEventSettings()),
      draftScope: "illegal-test",
      confirmMessage: "Confirm",
      onSubmit: submit,
    }),
  );
  fireEvent.change(await screen.findByLabelText("Import or edit PGN"), {
    target: { value: "1. e5" },
  });
  await user.click(screen.getByRole("button", { name: "Review result" }));
  expect(submit).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toBeTruthy();
});

it("polls only live public events and cleans up the timer", async () => {
  vi.useFakeTimers();
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  const players = makePlayers(2),
    settings = defaultEventSettings();
  const initial = {
    id: "live-test",
    name: "Live test",
    venue: "Venue",
    startsAt: null,
    status: "active",
    players,
    settings,
    matches: generateEventSchedule(players, settings),
    demo: false,
  };
  const view = render(createElement(TournamentView, { initial }));
  await vi.advanceTimersByTimeAsync(15000);
  expect(navigation.refresh).toHaveBeenCalledTimes(1);
  view.unmount();
  await vi.advanceTimersByTimeAsync(15000);
  expect(navigation.refresh).toHaveBeenCalledTimes(1);
});

it("reviews a validated backup before restoring the current practice event", async () => {
  const user = userEvent.setup(),
    onRestore = vi.fn(),
    settings = defaultEventSettings(),
    players = makePlayers(2);
  const event = {
    id: "restore-test",
    name: "Restored event",
    venue: "Room",
    settings,
    players,
    matches: generateEventSchedule(players, settings).map((m) => ({ ...m, revision: 0 })),
    published: true,
    audit: [],
  };
  render(createElement(PracticeBackup, { event: null, onRestore }));
  const file = new File([exportBackup(event)], "backup.json", { type: "application/json" });
  Object.defineProperty(file, "text", { value: async () => exportBackup(event) });
  fireEvent.change(screen.getByLabelText("Restore practice backup"), { target: { files: [file] } });
  const confirm = await screen.findByRole("button", { name: "Confirm restore practice event" });
  expect(onRestore).not.toHaveBeenCalled();
  await user.click(confirm);
  expect(onRestore).toHaveBeenCalledWith(event);
});

it("reports blocked storage while keeping the current draft usable", async () => {
  const players = makePlayers(2),
    spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });
  try {
    render(
      createElement(ResultEntry, {
        players,
        openMatches: generateEventSchedule(players, defaultEventSettings()),
        draftScope: "memory-only-test",
        confirmMessage: "Confirm",
        onSubmit: vi.fn(),
      }),
    );
    fireEvent.change(await screen.findByLabelText("Import or edit PGN"), {
      target: { value: "1. d4 d5" },
    });
    expect(screen.getByText(/Draft is in memory only/)).toBeTruthy();
    expect((screen.getByLabelText("Import or edit PGN") as HTMLTextAreaElement).value).toBe(
      "1. d4 d5",
    );
  } finally {
    spy.mockRestore();
  }
});

it("does not start public polling for a fictional demo", async () => {
  vi.useFakeTimers();
  const players = makePlayers(2),
    settings = defaultEventSettings();
  render(
    createElement(TournamentView, {
      initial: {
        id: "demo",
        name: "Demo event",
        venue: "Room",
        startsAt: null,
        status: "demo",
        settings,
        players,
        matches: generateEventSchedule(players, settings),
        demo: true,
      },
    }),
  );
  await vi.advanceTimersByTimeAsync(60000);
  expect(navigation.refresh).not.toHaveBeenCalled();
});
