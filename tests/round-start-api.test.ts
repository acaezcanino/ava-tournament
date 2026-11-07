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
import { POST } from "@/app/api/admin/tournaments/[id]/rounds/[round]/start/route";
const id = "11111111-1111-4111-8111-111111111111";
const ctx = (round: string, tid = id) => ({ params: Promise.resolve({ id: tid, round }) });
const req = () => new Request("http://localhost/api/admin/test", { method: "POST" });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdmin.mockResolvedValue({ adminId: "user_admin" });
  mocks.rpc.mockResolvedValue({ error: null });
});
it("denies non-admins before any database access", async () => {
  mocks.requireAdmin.mockResolvedValue({
    response: NextResponse.json({ error: "Denied" }, { status: 403 }),
  });
  expect((await POST(req(), ctx("1"))).status).toBe(403);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("rejects malformed ids and rounds with 404", async () => {
  for (const round of ["0", "-1", "1.5", "abc", ""])
    expect((await POST(req(), ctx(round))).status).toBe(404);
  expect((await POST(req(), ctx("1", "nope"))).status).toBe(404);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("starts the round as the verified admin and maps database refusals", async () => {
  const res = await POST(req(), ctx("2"));
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ message: "Round 2 started." });
  expect(mocks.rpc).toHaveBeenCalledWith("start_round", {
    p_tournament: id,
    p_round: 2,
    p_editor: "user_admin",
  });
  mocks.rpc.mockResolvedValue({ error: { code: "AV409", message: "already started" } });
  expect((await POST(req(), ctx("2"))).status).toBe(409);
});
