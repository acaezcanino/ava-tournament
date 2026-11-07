import Link from "next/link";
import { loadTournament, liveConfigured } from "@/lib/db";
import { TournamentView } from "@/components/TournamentView";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const tournament = await loadTournament();
  return (
    <>
      <section className="pageIntro homeOverview">
        <div><div className="eyebrow">OVER THE BOARD · CONNECTED BY AVA</div>
        <h1>Every round, in one place.</h1>
        <p>Find your board. Follow the standings. Spend more time with the game.</p></div>
        <div className="introActions">
          <Link className="button" href={tournament?"#follow-player":"/admin"}>{tournament?"Find my pairing":"Create an event"} <span aria-hidden="true">↗</span></Link>
          <Link className="button secondary" href="/start">How it works</Link>
        </div>
      </section>

      {tournament ? (
        <TournamentView initial={tournament} registrationEnabled={liveConfigured} />
      ) : (
        <div className="card empty">
          <h2>No tournaments yet</h2>
          <p>
            Your next club event starts here. Set up a round robin, add your players, then share the schedule.
          </p>
          <Link className="button" href="/admin">
            Open organizer dashboard
          </Link>
          <Link className="button secondary" href="/practice">Try a practice event</Link>
        </div>
      )}
    </>
  );
}
