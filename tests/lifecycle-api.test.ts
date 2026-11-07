import { beforeEach, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), requireAdmin: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getDb: () => ({ rpc: mocks.rpc }) }));
vi.mock("@/lib/permissions", () => ({ getAdminId: vi.fn() }));
vi.mock("@/app/api/_lib/http", async () => ({
  ...(await vi.importActual<Record<string, unknown>>("@/app/api/_lib/http")),
  requireAdmin: mocks.requireAdmin,
}));
import { POST } from "@/app/api/admin/tournaments/[id]/cancel/route";
import { PATCH } from "@/app/api/admin/tournaments/[id]/players/[playerId]/route";
const id = "11111111-1111-4111-8111-111111111111",
  playerId = "22222222-2222-4222-8222-222222222222";
const ctx = { params: Promise.resolve({ id, playerId }) };
const req = (body: unknown) =>
  new Request("http://localhost/api/admin/test", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdmin.mockResolvedValue({ adminId: "user_admin" });
  mocks.rpc.mockResolvedValue({ error: null });
});
it("denies both mutations before validation or database access", async () => {
  mocks.requireAdmin.mockResolvedValue({
    response: NextResponse.json({ error: "Denied" }, { status: 403 }),
  });
  expect((await POST(req({}), ctx)).status).toBe(403);
  expect((await PATCH(req({}), ctx)).status).toBe(403);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("validates IDs, cancellation reasons, expected state and participant details", async () => {
  expect((await POST(req({ reason: "x", expectedStatus: "active" }), ctx)).status).toBe(400);
  expect(
    (await POST(req({ reason: "Venue closed", expectedStatus: "completed" }), ctx)).status,
  ).toBe(400);
  expect((await PATCH(req({ name: "Valid name", rating: 1.5 }), ctx)).status).toBe(400);
  expect(
    (await PATCH(req({ name: "Valid name", rating: null, clerk_user_id: "user_other" }), ctx))
      .status,
  ).toBe(400);
  expect(
    (
      await POST(req({ reason: "Venue closed", expectedStatus: "active" }), {
        params: Promise.resolve({ id: "invalid" }),
      })
    ).status,
  ).toBe(404);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("records the verified admin and rejects stale cancellation with 409", async () => {
  const body = { reason: " Venue closed ", expectedStatus: "active" };
  expect((await POST(req(body), ctx)).status).toBe(200);
  expect(mocks.rpc).toHaveBeenCalledWith("cancel_tournament", {
    p_tournament: id,
    p_reason: "Venue closed",
    p_editor: "user_admin",
    p_expected_status: "active",
  });
  mocks.rpc.mockResolvedValue({ error: { code: "AV409", message: "Event state changed" } });
  expect((await POST(req(body), ctx)).status).toBe(409);
});
it("saves event-scoped participant details and respects roster locks", async () => {
  const body = { name: " Corrected name ", rating: null };
  expect((await PATCH(req(body), ctx)).status).toBe(200);
  expect(mocks.rpc).toHaveBeenCalledWith("update_event_player", {
    p_tournament: id,
    p_player: playerId,
    p_name: "Corrected name",
    p_rating: null,
    p_editor: "user_admin",
  });
  mocks.rpc.mockResolvedValue({ error: { code: "AV409", message: "Roster locked" } });
  expect((await PATCH(req(body), ctx)).status).toBe(409);
});
