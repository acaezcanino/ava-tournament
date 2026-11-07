import Link from "next/link";
import { loadTournament, liveConfigured } from "@/lib/db";
import { TournamentView } from "@/components/TournamentView";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const tournament = await loadTournament();
  return (
    <>
      <section className="hero">
        <div className="eyebrow">CHESS COMPETITION PLATFORM</div>
        <h1>
          Every move counts.
          <br />
          <span>Every round matters.</span>
        </h1>
        <p>
          Run your in-person chess tournament. Publish the pairings, track results and see who is
          leading—live from any device.
        </p>
        <Link className="button" href="/start">
          New here? Start here
        </Link>
      </section>

      {tournament ? (
        <TournamentView initial={tournament} registrationEnabled={liveConfigured} />
      ) : (
        <div className="card empty">
          <h2>No tournaments yet</h2>
          <p>
            The organizer can create the first tournament in the admin dashboard after connecting
            Clerk and Supabase.
          </p>
          <Link className="button" href="/admin">
            Open organizer dashboard
          </Link>
        </div>
      )}
    </>
  );
}
