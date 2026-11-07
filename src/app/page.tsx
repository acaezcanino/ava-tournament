import Link from "next/link";
import { loadTournament, liveConfigured } from "@/lib/db";
import { TournamentView } from "@/components/TournamentView";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const tournament = await loadTournament();
  if (tournament) {
    return <TournamentView initial={tournament} registrationEnabled={liveConfigured} />;
  }
  return (
    <section className="homeEmpty">
      <h1>No tournaments yet</h1>
      <p className="muted">
        Set up a round robin, add your players and publish the pairings. Everyone can then follow
        the boards here.
      </p>
      <div className="introActions">
        <Link className="button" href="/admin">
          Open organizer dashboard
        </Link>
        <Link className="button secondary" href="/practice">
          Try a practice event
        </Link>
      </div>
    </section>
  );
}
