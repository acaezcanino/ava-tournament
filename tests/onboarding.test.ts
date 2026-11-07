// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
const state = vi.hoisted(() => ({ isLoaded: true, isSignedIn: false }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => state,
  SignInButton: ({ children }: { children: unknown }) => children,
}));
import StartPage from "@/app/start/page";
import { OrganizerAccess } from "@/components/OrganizerAccess";
import { DemoAdminDashboard } from "@/components/DemoAdminDashboard";
import { TournamentView } from "@/components/TournamentView";
import { defaultEventSettings } from "@/lib/event-settings";
import { generateEventSchedule } from "@/lib/event-schedule";
import { makePlayers } from "./helpers";

beforeEach(() => {
  localStorage.clear();
  state.isSignedIn = false;
});
afterEach(cleanup);
it("gives spectators, players and organizers a clear starting path", () => {
  render(createElement(StartPage));
  expect(
    screen
      .getByRole("link", { name: "Try a practice event without an account" })
      .getAttribute("href"),
  ).toBe("/practice");
  expect(screen.getByRole("link", { name: "View the tournament" }).getAttribute("href")).toBe(
    "/#pairings",
  );
  expect(screen.getByRole("link", { name: "Find my next opponent" }).getAttribute("href")).toBe(
    "/#follow-player",
  );
  expect(screen.getByRole("link", { name: "Open organizer dashboard" }).getAttribute("href")).toBe(
    "/admin",
  );
});
it("helps a new organizer publish a sample event without typing a roster", async () => {
  const user = userEvent.setup();
  render(createElement(DemoAdminDashboard));
  expect(
    screen
      .getByRole("region", { name: "Organizer progress" })
      .querySelector('[aria-current="step"]')?.textContent,
  ).toContain("Set up event");
  fireEvent.change(screen.getByLabelText("Maximum players"), { target: { value: "8" } });
  fireEvent.change(screen.getByLabelText("Number of pools"), { target: { value: "2" } });
  await user.click(screen.getByRole("button", { name: "Save event settings" }));
  await user.click(screen.getByRole("button", { name: "Add 8 sample players" }));
  expect(screen.getByText(/Schedule preview: 12 games/)).toBeTruthy();
  expect(
    screen
      .getByRole("region", { name: "Organizer progress" })
      .querySelector('[aria-current="step"]')?.textContent,
  ).toContain("Publish pairings");
  await user.click(screen.getByRole("button", { name: "Generate all round-robin pairings" }));
  await user.click(screen.getByRole("button", { name: "Confirm publish schedule" }));
  expect(
    screen
      .getByRole("region", { name: "Organizer progress" })
      .querySelector('[aria-current="step"]')?.textContent,
  ).toContain("Record results");
});
it("offers sign-in to signed-out organizers and explains denied access to non-admins", () => {
  const view = render(createElement(OrganizerAccess));
  expect(screen.getByRole("button", { name: "Sign in as organizer" })).toBeTruthy();
  state.isSignedIn = true;
  view.rerender(createElement(OrganizerAccess));
  expect(screen.queryByRole("button", { name: "Sign in as organizer" })).toBeNull();
  expect(screen.getByText(/not approved to manage this event/)).toBeTruthy();
});
it("does not invite players to join a tournament after registration has closed", () => {
  const players = makePlayers(2),
    settings = defaultEventSettings();
  render(
    createElement(TournamentView, {
      initial: {
        id: "event",
        name: "Test event",
        venue: "Room",
        startsAt: null,
        status: "active",
        settings,
        players,
        matches: generateEventSchedule(players, settings),
        demo: false,
      },
      registrationEnabled: true,
    }),
  );
  expect(screen.getByText(/Registration is closed/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Sign in to join" })).toBeNull();
});
