// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
const navigation = vi.hoisted(() => ({ pathname: "/", refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: navigation.refresh }),
  usePathname: () => navigation.pathname,
}));
import { TournamentView } from "@/components/TournamentView";
import { SiteNavigation } from "@/components/SiteNavigation";
import { generateEventSchedule } from "@/lib/event-schedule";
import { defaultEventSettings, eventPools } from "@/lib/event-settings";
import { makePlayers } from "./helpers";
function fixture() {
  const players = makePlayers(8),
    settings = { ...defaultEventSettings(), poolCount: 2 };
  return {
    id: "public-test",
    name: "Public Journey Event",
    venue: "Club",
    startsAt: null,
    status: "active",
    players,
    settings,
    matches: generateEventSchedule(players, settings),
    demo: false,
  };
}
beforeEach(() => {
  navigation.pathname = "/";
});
afterEach(cleanup);
it("requires an explicit player choice and selects that player's pool automatically", async () => {
  const user = userEvent.setup(),
    initial = fixture();
  render(createElement(TournamentView, { initial }));
  expect((screen.getByLabelText("Choose player") as HTMLSelectElement).value).toBe("");
  expect(screen.queryByText(/You play White|You play Black/)).toBeNull();
  const target = eventPools(initial.players, initial.settings)[1].players[0];
  await user.selectOptions(screen.getByLabelText("Choose player"), target.id);
  expect((screen.getByLabelText("View pool") as HTMLSelectElement).value).toBe("2");
  expect(screen.getByText(/You play White|You play Black/)).toBeTruthy();
  await user.selectOptions(screen.getByLabelText("View pool"), "1");
  expect((screen.getByLabelText("Choose player") as HTMLSelectElement).value).toBe("");
  expect(screen.queryByText(/You play White|You play Black/)).toBeNull();
});
it("distinguishes unpublished schedules from a finished player's games", async () => {
  const user = userEvent.setup(),
    initial = fixture();
  const view = render(
    createElement(TournamentView, { initial: { ...initial, status: "registration", matches: [] } }),
  );
  await user.selectOptions(screen.getByLabelText("Choose player"), initial.players[0].id);
  expect(screen.getByText("Pairings not published")).toBeTruthy();
  const matches = initial.matches.map((m) =>
    m.whiteId === initial.players[0].id || m.blackId === initial.players[0].id
      ? { ...m, result: "1-0" as const }
      : m,
  );
  view.rerender(createElement(TournamentView, { initial: { ...initial, matches } }));
  expect(screen.getByText("Your games are complete")).toBeTruthy();
  expect(screen.queryByText("Pool complete.")).toBeNull();
});
it("supports keyboard tabs with one focus target and a labeled panel", async () => {
  const user = userEvent.setup();
  render(createElement(TournamentView, { initial: fixture() }));
  const pairings = screen.getByRole("tab", { name: "Pairings" });
  pairings.focus();
  await user.keyboard("{ArrowRight}");
  const standings = screen.getByRole("tab", { name: "Standings" });
  expect(document.activeElement).toBe(standings);
  expect(standings.getAttribute("aria-selected")).toBe("true");
  expect(pairings.tabIndex).toBe(-1);
  expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(standings.id);
  await user.keyboard("{End}");
  expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Players" }));
  await user.keyboard("{Home}");
  expect(document.activeElement).toBe(pairings);
});
it("keeps tab IDs unique when multiple event views share a page", () => {
  render(
    createElement(
      "div",
      null,
      createElement(TournamentView, { initial: fixture() }),
      createElement(TournamentView, { initial: fixture() }),
    ),
  );
  const ids = screen.getAllByRole("tab").map((tab) => tab.id);
  expect(new Set(ids).size).toBe(ids.length);
});
it.each([
  ["/", "Tournament"],
  ["/t/event", "Tournament"],
  ["/practice", "Practice"],
  ["/admin", "Organize"],
  ["/start", "Get started"],
])("marks the current destination for %s", (pathname, label) => {
  navigation.pathname = pathname;
  render(createElement("nav", null, createElement(SiteNavigation)));
  expect(screen.getByRole("link", { name: label }).getAttribute("aria-current")).toBe("page");
  expect(
    screen.getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page"),
  ).toHaveLength(1);
});
