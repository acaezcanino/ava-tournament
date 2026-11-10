import { redirect } from "next/navigation";
import { liveConfigured } from "@/lib/db";
import { DemoAdminDashboard } from "@/components/DemoAdminDashboard";

export const dynamic = "force-dynamic";

/** Organizer tools live on the venue display. Practice mode keeps its local dashboard. */
export default function AdminPage() {
  if (!liveConfigured) return <DemoAdminDashboard />;
  redirect("/display");
}
