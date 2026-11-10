import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CreateTournament } from "@/components/CreateTournament";
import { DemoAdminDashboard } from "@/components/DemoAdminDashboard";
import { liveConfigured, loadTournament } from "@/lib/db";
import { getAdminId } from "@/lib/permissions";
import type { TournamentFormat } from "@/lib/tournament";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Create · AVA.uprb" };

const SYSTEMS: Record<string, { format: TournamentFormat; label: string }> = {
  swiss: { format: "swiss", label: "Swiss system" },
  "round-robin": { format: "round_robin", label: "Round robin" },
};

export default async function CreatePage({ params }: { params: Promise<{ format: string }> }) {
  const { format } = await params;
  if (!Object.hasOwn(SYSTEMS, format)) notFound();
  const system = SYSTEMS[format];

  if (!liveConfigured) return <DemoAdminDashboard initialFormat={system.format} />;

  const adminId = await getAdminId();
  if (!adminId) {
    return (
      <div className="adminLayout">
        <h1>{system.label}</h1>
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
      <h1>{system.label}</h1>
      {stillOpen ? (
        <div className="card">
          <h2>{latest.name} is still open</h2>
          <Link className="button" href="/admin">
            Organizer
          </Link>
        </div>
      ) : (
        <CreateTournament format={system.format} />
      )}
    </div>
  );
}
