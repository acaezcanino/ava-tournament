import Link from "next/link";
import { loadTournament, liveConfigured } from "@/lib/db";
import { TournamentView } from "@/components/TournamentView";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ tab?: string | string[] }> };

export default async function EventsPage({ searchParams }: Props) {
  const { tab } = await searchParams;
  const initialTab = tab === "standings" || tab === "players" ? tab : "pairings";
  const tournament = await loadTournament();

  return (
    <>
      <section className="hero">
        <h1>Events</h1>
      </section>

      {tournament ? (
        <TournamentView
          key={initialTab}
          initial={tournament}
          initialTab={initialTab}
          registrationEnabled={liveConfigured}
        />
      ) : (
        <div className="card empty">
          <h2>No tournaments yet</h2>
          <Link className="button" href="/admin">
            Organizer
          </Link>
        </div>
      )}
    </>
  );
}
