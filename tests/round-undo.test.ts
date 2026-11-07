// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), requireAdmin: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getDb: () => ({ rpc: mocks.rpc }) }));
vi.mock("@/lib/permissions", () => ({ getAdminId: vi.fn() }));
vi.mock("@/app/api/_lib/http", async () => ({
  ...(await vi.importActual<Record<string, unknown>>("@/app/api/_lib/http")),
  requireAdmin: mocks.requireAdmin,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { DELETE } from "@/app/api/admin/tournaments/[id]/rounds/[round]/start/route";
import { RoundControl } from "@/components/RoundControl";
import { defaultEventSettings } from "@/lib/event-settings";
import { generateEventSchedule } from "@/lib/event-schedule";
import {
  recordPracticeResult,
  startPracticeRound,
  undoPracticeRoundStart,
  validatePracticeEvent,
  type PracticeEvent,
} from "@/lib/practice-event";
import { makePlayers } from "./helpers";

const id = "11111111-1111-4111-8111-111111111111";
const ctx = (round: string) => ({ params: Promise.resolve({ id, round }) });
const req = () => new Request("http://localhost/api/admin/test", { method: "DELETE" });

const players = makePlayers(4);
const settings = defaultEventSettings();
const practice = (): PracticeEvent => ({
  id: "undo-test",
  name: "Undo test",
  venue: "",
  players,
  settings,
  published: true,
  audit: [],
  matches: generateEventSchedule(players, settings).map((m) => ({ ...m, revision: 0 })),
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdmin.mockResolvedValue({ adminId: "user_admin" });
  mocks.rpc.mockResolvedValue({ error: null });
});
afterEach(cleanup);

it("denies non-admins before any database access", async () => {
  mocks.requireAdmin.mockResolvedValue({
    response: NextResponse.json({ error: "Denied" }, { status: 403 }),
  });
  expect((await DELETE(req(), ctx("1"))).status).toBe(403);
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it("undoes the round as the verified admin", async () => {
  const res = await DELETE(req(), ctx("2"));
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ message: "Start of round 2 undone." });
  expect(mocks.rpc).toHaveBeenCalledWith("undo_round_start", {
    p_tournament: id,
    p_round: 2,
    p_editor: "user_admin",
  });
});

it("returns unfinished practice boards to waiting and keeps saved results", () => {
  const started = startPracticeRound(practice(), 1);
  const first = started.matches.find((m) => m.round === 1)!;
  const undone = undoPracticeRoundStart(recordPracticeResult(started, first.id, "1-0", ""), 1);
  const round = undone.matches.filter((m) => m.round === 1);
  expect(round.find((m) => m.id === first.id)).toMatchObject({ result: "1-0" });
  expect(round.filter((m) => !m.result).every((m) => m.startedAt === null)).toBe(true);
  expect(undone.activity?.at(-1)).toMatchObject({
    action: "round_start_undone",
    description: "Start of round 1 undone.",
  });
  expect(() => validatePracticeEvent(undone)).not.toThrow();
  expect(startPracticeRound(undone, 1).matches.some((m) => m.startedAt)).toBe(true);
});

it("refuses to undo an earlier round or one with nothing in progress", () => {
  const event = practice();
  expect(() => undoPracticeRoundStart(event, 1)).toThrow(/no games in progress/);
  const both = startPracticeRound(startPracticeRound(event, 1), 2);
  expect(() => undoPracticeRoundStart(both, 1)).toThrow(/later round/);
});

it("asks for confirmation before undoing, and offers it only while games are in play", async () => {
  const user = userEvent.setup();
  const onUndoRound = vi.fn();
  const props = {
    players,
    settings,
    onUndoRound,
    onStartRound: vi.fn(),
    onRecord: vi.fn(async () => true),
    displayHref: "/practice/display",
    draftScope: "undo-test",
  };
  const view = render(createElement(RoundControl, { ...props, matches: practice().matches }));
  expect(screen.queryByRole("button", { name: /Undo start/ })).toBeNull();
  view.rerender(
    createElement(RoundControl, {
      ...props,
      matches: startPracticeRound(practice(), 1).matches,
    }),
  );
  await user.click(screen.getByRole("button", { name: "Undo start of round 1" }));
  expect(onUndoRound).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Undo start" }));
  expect(onUndoRound).toHaveBeenCalledWith(1);
});
