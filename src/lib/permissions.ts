import "server-only";
import { auth } from "@clerk/nextjs/server";
import { authConfigured } from "./db";
export async function getAdminId():Promise<string|null> {
  if(!authConfigured) return null;
  const {userId}=await auth();
  const allowed=(process.env.ADMIN_CLERK_USER_IDS||"").split(",").map(x=>x.trim()).filter(Boolean);
  return userId && allowed.includes(userId) ? userId : null;
}
