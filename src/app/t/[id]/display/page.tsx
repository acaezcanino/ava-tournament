import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadTournament } from "@/lib/db";
import { VenueBoard } from "@/components/VenueDisplay";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Venue display" };

/** Public, read-only. Shows only what the public tournament page already shows. */
export default async function VenueDisplayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tournament = await loadTournament(id);
  if (!tournament) notFound();
  return (
    <VenueBoard
      event={tournament}
      preview={tournament.demo}
      refresh={!tournament.demo}
      exitHref={tournament.demo ? "/" : `/t/${tournament.id}`}
    />
  );
}
