import { notFound } from "next/navigation";
import { loadTournament, liveConfigured } from "@/lib/db";
import { TournamentView } from "@/components/TournamentView";

export const dynamic = "force-dynamic";

export default async function TournamentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tournament = await loadTournament(id);
  if (!tournament) notFound();
  return <TournamentView initial={tournament} registrationEnabled={liveConfigured} />;
}
