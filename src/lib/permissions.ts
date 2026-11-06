import "server-only";
import { auth } from "@clerk/nextjs/server";
import { authConfigured } from "./db";

/**
 * Returns the signed-in Clerk user id if (and only if) it is listed in
 * ADMIN_CLERK_USER_IDS (comma-separated). Returns null in every other case,
 * including when Clerk is not configured. Always call this on the server.
 */
export async function getAdminId(): Promise<string | null> {
  if (!authConfigured) return null;
  const { userId } = await auth();
  if (!userId) return null;
  const allowed = (process.env.ADMIN_CLERK_USER_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return allowed.includes(userId) ? userId : null;
}
