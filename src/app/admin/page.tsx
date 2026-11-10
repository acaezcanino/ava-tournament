import { getAdminId } from "@/lib/permissions";
import { liveConfigured, loadTournament } from "@/lib/db";
import { AdminConsole } from "@/components/AdminConsole";
import { DemoAdminDashboard } from "@/components/DemoAdminDashboard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  // Without Clerk + Supabase, offer a clearly labeled, browser-only practice dashboard.
  if (!liveConfigured) return <DemoAdminDashboard />;

  const adminId = await getAdminId();
  if (!adminId) {
    return (
      <div className="adminLayout">
        <h1>Organizer dashboard</h1>
        <div className="card">
          <h2>Admin account required</h2>
        </div>
      </div>
    );
  }

  const tournament = await loadTournament();
  return <AdminConsole initial={tournament} />;
}
