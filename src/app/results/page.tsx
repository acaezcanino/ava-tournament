import type { Metadata } from "next";
import Link from "next/link";
import { loadTournament } from "@/lib/db";
import { standings } from "@/lib/tournament";
import { ResultsPodium } from "@/components/ResultsPodium";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Results · AVA.uprb" };

export default async function ResultsPage() {
  const tournament = await loadTournament();

  if (!tournament || tournament.status !== "completed") {
    return (
      <div className="card empty" style={{ marginTop: 40 }}>
        <h2>Results aren&apos;t ready yet</h2>
        <Link className="button" href="/events">
          View the event
        </Link>
      </div>
    );
  }

  return (
    <ResultsPodium
      title={tournament.name}
      rows={standings(tournament.players, tournament.matches, tournament.byes)}
    />
  );
}
