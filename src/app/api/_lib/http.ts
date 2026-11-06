import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { authConfigured, dbConfigured } from "@/lib/db";
import { getAdminId } from "@/lib/permissions";

/** Every error response uses the same shape: { error: string }. */
export function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export function ok(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status });
}

const UUID = z.uuid();
export const isUuid = (value: string) => UUID.safeParse(value).success;

/**
 * Server-side admin gate. Returns the admin's Clerk user id, or a ready-made
 * error response (503 not configured, 403 not an admin) that the route returns as is.
 */
export async function requireAdmin(): Promise<{ adminId: string } | { response: NextResponse }> {
  if (!authConfigured || !dbConfigured) {
    return { response: fail(503, "The live tournament backend is not configured.") };
  }
  const adminId = await getAdminId();
  if (!adminId) return { response: fail(403, "Administrator access required.") };
  return { adminId };
}

/** Parse a JSON body with a zod schema; returns data or a 400 response with readable text. */
export async function parseBody<T extends z.ZodType>(
  req: Request,
  schema: T,
): Promise<{ data: z.output<T> } | { response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { response: fail(400, "Request body must be valid JSON.") };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { response: fail(400, z.prettifyError(parsed.error)) };
  return { data: parsed.data };
}

/**
 * Translate a Supabase/Postgres error into an HTTP response.
 * The SQL functions raise custom SQLSTATEs: AV404 = not found, AV409 = conflict,
 * and plain `raise exception` (P0001) for validation problems.
 * Anything else is an unexpected server error and its message is not leaked.
 */
export function dbError(error: { code?: string; message: string }) {
  if (error.code === "AV404") return fail(404, error.message);
  if (error.code === "AV409") return fail(409, error.message);
  if (error.code === "23505") return fail(409, "That record already exists.");
  if (error.code === "P0001") return fail(400, error.message);
  console.error("[api] database error", error.code, error.message);
  return fail(500, "Unexpected database error.");
}

/** Catch-all for thrown exceptions (network failures, bad config). */
export function unexpected(e: unknown) {
  console.error("[api] unexpected error", e);
  return fail(500, "Unexpected server error.");
}
