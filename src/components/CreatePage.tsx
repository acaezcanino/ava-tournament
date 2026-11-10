import Link from "next/link";
import { CreateTournament } from "./CreateTournament";
import { DemoAdminDashboard } from "./DemoAdminDashboard";
import { liveConfigured, loadTournament } from "@/lib/db";
import { getAdminId } from "@/lib/permissions";
import type { TournamentFormat } from "@/lib/tournament";

/** Shared body of the create pages. Without a format, the page offers the system choice. */
export async function CreatePage({ format, title }: { format?: TournamentFormat; title: string }) {
  if (!liveConfigured) return <DemoAdminDashboard initialFormat={format} />;

  const adminId = await getAdminId();
  if (!adminId) {
    return (
      <div className="adminLayout">
        <h1>{title}</h1>
        <div className="card">
          <h2>Admin account required</h2>
        </div>
      </div>
    );
  }

  const latest = await loadTournament();
  const stillOpen = latest && (latest.status === "registration" || latest.status === "active");

  return (
    <div className="adminLayout">
      <h1>{title}</h1>
      {stillOpen ? (
        <div className="card">
          <h2>{latest.name} is still open</h2>
          <Link className="button" href="/display">
            Venue Display
          </Link>
        </div>
      ) : (
        <CreateTournament format={format} />
      )}
    </div>
  );
}
