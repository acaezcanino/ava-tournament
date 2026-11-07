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
import { PATCH } from "@/app/api/admin/matches/[id]/result/route";
const id = "11111111-1111-4111-8111-111111111111",
  ctx = { params: Promise.resolve({ id }) };
const request = (body: unknown) =>
  new Request("http://localhost/api/admin/test/result", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
const payload = {
  result: "1/2-1/2",
  pgn: "1. e4 e5",
  reason: "Signed score sheet",
  expectedRevision: 1,
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdmin.mockResolvedValue({ adminId: "user_admin" });
  mocks.rpc.mockResolvedValue({ error: null });
});
it("rejects unauthorized corrections without touching the database", async () => {
  mocks.requireAdmin.mockResolvedValue({
    response: NextResponse.json({ error: "Denied" }, { status: 403 }),
  });
  expect((await PATCH(request(payload), ctx)).status).toBe(403);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("rejects missing reasons and illegal PGN", async () => {
  expect((await PATCH(request({ ...payload, reason: "" }), ctx)).status).toBe(400);
  expect((await PATCH(request({ ...payload, pgn: "1. e5" }), ctx)).status).toBe(400);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("saves the editor and expected revision, mapping stale writes to 409", async () => {
  expect((await PATCH(request(payload), ctx)).status).toBe(200);
  expect(mocks.rpc).toHaveBeenCalledWith("correct_match", {
    p_match: id,
    p_result: "1/2-1/2",
    p_pgn: "1. e4 e5",
    p_reason: "Signed score sheet",
    p_editor: "user_admin",
    p_expected_revision: 1,
  });
  mocks.rpc.mockResolvedValue({ error: { code: "AV409", message: "Result changed" } });
  expect((await PATCH(request(payload), ctx)).status).toBe(409);
});
