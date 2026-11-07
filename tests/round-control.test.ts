// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
const navigation = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
import { DemoAdminDashboard } from "@/components/DemoAdminDashboard";
import { RoundControl } from "@/components/RoundControl";
import { duplicateNameMessage } from "@/components/OrganizerSteps";
import { defaultEventSettings } from "@/lib/event-settings";
import { generateEventSchedule } from "@/lib/event-schedule";
import type { PracticeEvent } from "@/lib/practice-event";
import { makePlayers } from "./helpers";

const key = "chess-round-demo-organizer-v1";
const players = makePlayers(4);
const settings = defaultEventSettings();
const schedule = generateEventSchedule(players, settings).map((m) => ({ ...m, revision: 0 }));

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

function renderControl(started: boolean) {
  const onStartRound = vi.fn();
  const onRecord = vi.fn(async () => true);
  const matches = schedule.map((m) =>
    started && m.round === 1 ? { ...m, startedAt: "2026-01-01T10:00:00.000Z" } : m,
  );
  render(
    createElement(RoundControl, {
      players,
      matches,
      settings,
      onStartRound,
      onRecord,
      displayHref: "/practice/display",
      draftScope: "round-control-test",
    }),
  );
  return { onStartRound, onRecord, matches };
}

it("offers one clear Start round button before play and calls it with the round number", async () => {
  const user = userEvent.setup();
  const { onStartRound } = renderControl(false);
  expect(screen.getByRole("heading", { name: /^Round 1 of 3$/ })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Open venue display" }).getAttribute("href")).toBe(
    "/practice/display",
  );
  await user.click(screen.getByRole("button", { name: "Start round 1" }));
  expect(onStartRound).toHaveBeenCalledWith(1);
});

it("confirms a quick result inline before saving and lets the organizer cancel", async () => {
  const user = userEvent.setup();
  const confirm = vi.spyOn(window, "confirm");
  const { onRecord, matches } = renderControl(true);
  expect(screen.queryByRole("button", { name: "Start round 1" })).toBeNull();
  const first = matches.find((m) => m.round === 1 && m.board === 1)!;

  await user.click(screen.getByRole("button", { name: "Draw, board 1" }));
  expect(screen.getByText("Save Draw?")).toBeTruthy();
  expect(onRecord).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Cancel, board 1" }));
  expect(onRecord).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "White won, board 1" }));
  expect(screen.getByText("Save White won?")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Save White won, board 1" }));
  expect(onRecord).toHaveBeenCalledWith(first.id, "1-0", "");
  expect(confirm).not.toHaveBeenCalled();
});

it("opens the full result form from More options", async () => {
  const user = userEvent.setup();
  renderControl(true);
  await user.click(screen.getByRole("button", { name: "More options, board 1" }));
  expect(await screen.findByLabelText("Official game outcome")).toBeTruthy();
});

it("rejects a duplicate player name, ignoring case and spacing", async () => {
  expect(duplicateNameMessage([{ name: "Ana Uno" }], "  ana uno ")).toBe(
    "ana uno is already on the list. Add a middle initial so boards stay clear.",
  );
  expect(duplicateNameMessage([{ name: "Ana Uno" }], "Ana Dos")).toBeNull();

  const user = userEvent.setup();
  const event: PracticeEvent = {
    id: "dup-test",
    name: "Dup Event",
    venue: "",
    players: [{ id: "a", name: "Ana Uno", rating: null }],
    settings,
    published: false,
    matches: [],
    audit: [],
  };
  localStorage.setItem(key, JSON.stringify(event));
  render(createElement(DemoAdminDashboard));
  fireEvent.change(await screen.findByLabelText("Player name"), { target: { value: "ANA UNO " } });
  await user.click(screen.getByRole("button", { name: "Add player" }));
  expect(screen.getAllByText(/already on the list\. Add a middle initial/).length).toBeGreaterThan(
    0,
  );
  expect(JSON.parse(localStorage.getItem(key)!).players).toHaveLength(1);
});
