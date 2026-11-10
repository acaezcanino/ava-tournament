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
        <p>See the pairings, follow a player and check who is leading.</p>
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
