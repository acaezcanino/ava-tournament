import { beforeEach, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { defaultEventSettings } from "@/lib/event-settings";

const mocks = vi.hoisted(() => ({ requireAdmin: vi.fn(), rpc: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getDb: () => ({ rpc: mocks.rpc }) }));
vi.mock("@/app/api/_lib/http", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/app/api/_lib/http");
  return { ...actual, requireAdmin: mocks.requireAdmin };
});
vi.mock("@/lib/permissions", () => ({ getAdminId: vi.fn() }));
import { PATCH } from "@/app/api/admin/tournaments/[id]/settings/route";

const id = "11111111-1111-4111-8111-111111111111";
const context = { params: Promise.resolve({ id }) };
const request = (body: unknown) =>
  new Request("http://localhost/api/admin/test/settings", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdmin.mockResolvedValue({ adminId: "user_test" });
  mocks.rpc.mockResolvedValue({ error: null });
});

it("denies unauthorized setting changes before database access", async () => {
  mocks.requireAdmin.mockResolvedValue({
    response: NextResponse.json({ error: "Denied" }, { status: 403 }),
  });
  expect((await PATCH(request({}), context)).status).toBe(403);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("validates dynamic settings before saving", async () => {
  expect(
    (
      await PATCH(
        request({
          name: "Test event",
          venue: "",
          settings: { ...defaultEventSettings(), poolCount: 50 },
        }),
        context,
      )
    ).status,
  ).toBe(400);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("sends valid settings through the atomic locked database function", async () => {
  const settings = { ...defaultEventSettings(), poolCount: 2 };
  expect(
    (await PATCH(request({ name: "Test event", venue: "Test room", settings }), context)).status,
  ).toBe(200);
  expect(mocks.rpc).toHaveBeenCalledWith("update_tournament_settings", {
    p_tournament: id,
    p_name: "Test event",
    p_venue: "Test room",
    p_settings: settings,
  });
});
