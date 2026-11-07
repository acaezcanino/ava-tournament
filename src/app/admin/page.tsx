import { getAdminId } from "@/lib/permissions";
import { liveConfigured, loadTournament, loadAdminAudit, loadAdminActivity } from "@/lib/db";
import { AdminConsole } from "@/components/AdminConsole";
import { DemoAdminDashboard } from "@/components/DemoAdminDashboard";
import { OrganizerAccess } from "@/components/OrganizerAccess";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  // Without Clerk + Supabase, offer a clearly labeled, browser-only practice dashboard.
  if (!liveConfigured) return <DemoAdminDashboard />;

  const adminId = await getAdminId();
  if (!adminId) {
    return <OrganizerAccess />;
  }

  const tournament = await loadTournament();
  const audit = tournament ? await loadAdminAudit(tournament.id) : [];
  const activity = tournament ? await loadAdminActivity(tournament.id) : [];
  return <AdminConsole initial={tournament} audit={audit} activity={activity} />;
}
