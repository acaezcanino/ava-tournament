import type { Metadata } from "next";
import Link from "next/link";
import { loadTournament } from "@/lib/db";
import { demoHallMatches } from "@/lib/demo";
import { HallDisplay } from "@/components/HallDisplay";
import { AutoRefresh } from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Venue display · AVA.uprb" };

export default async function DisplayPage() {
  const tournament = await loadTournament();

  if (!tournament) {
    return (
      <div className="card empty">
        <h2>No tournaments yet</h2>
        <p>The venue display will appear here once an organizer publishes a tournament.</p>
        <Link className="button" href="/admin">
          Open organizer dashboard
        </Link>
      </div>
    );
  }

  // The preview uses fixed sample results so the screen shows finished boards and standings.
  const data = tournament.demo ? { ...tournament, matches: demoHallMatches } : tournament;

  return (
    <>
      <AutoRefresh />
      <HallDisplay tournament={data} />
    </>
  );
}
