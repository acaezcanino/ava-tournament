import { beforeEach, afterEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ auth: vi.fn(), authConfigured: true, dbConfigured: true }));
vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ auth: state.auth }));
vi.mock("@/lib/db", () => ({
  get authConfigured() {
    return state.authConfigured;
  },
  get dbConfigured() {
    return state.dbConfigured;
  },
}));
import { getAdminId } from "@/lib/permissions";
import { requireAdmin } from "@/app/api/_lib/http";
beforeEach(() => {
  vi.clearAllMocks();
  state.authConfigured = true;
  state.dbConfigured = true;
  state.auth.mockResolvedValue({ userId: null });
  vi.stubEnv("ADMIN_CLERK_USER_IDS", " user_admin, user_friend ");
});
afterEach(() => vi.unstubAllEnvs());
it("uses the verified server identity and the explicit administrator allowlist", async () => {
  state.auth.mockResolvedValue({ userId: "user_friend" });
  expect(await getAdminId()).toBe("user_friend");
  expect(await requireAdmin()).toEqual({ adminId: "user_friend" });
});
it("rejects signed-out and signed-in non-admin users", async () => {
  expect(await getAdminId()).toBeNull();
  state.auth.mockResolvedValue({ userId: "user_player" });
  expect(await getAdminId()).toBeNull();
  const gate = await requireAdmin();
  expect("response" in gate && gate.response.status).toBe(403);
});
it("keeps admin mutations disabled when either required service is not configured", async () => {
  state.dbConfigured = false;
  const gate = await requireAdmin();
  expect("response" in gate && gate.response.status).toBe(503);
  expect(state.auth).not.toHaveBeenCalled();
  state.dbConfigured = true;
  state.authConfigured = false;
  expect(await getAdminId()).toBeNull();
});
