import type { Metadata } from "next";
import { loadTournament } from "@/lib/db";
import { demoHallMatches } from "@/lib/demo";
import { getAdminId } from "@/lib/permissions";
import { HallDisplay } from "@/components/HallDisplay";
import { AutoRefresh } from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Venue display · AVA.uprb" };

type Props = { searchParams: Promise<{ round?: string | string[] }> };

export default async function DisplayPage({ searchParams }: Props) {
  const { round } = await searchParams;
  const requestedRound = typeof round === "string" ? Number(round) : undefined;
  const tournament = await loadTournament();

  if (!tournament) {
    return (
      <div className="card empty">
        <h2>No tournaments yet</h2>
      </div>
    );
  }

  // The preview uses fixed sample results so the screen shows finished boards and standings.
  const data = tournament.demo ? { ...tournament, matches: demoHallMatches } : tournament;
  const canManage = !tournament.demo && Boolean(await getAdminId());

  return (
    <>
      <AutoRefresh />
      <HallDisplay tournament={data} canManage={canManage} requestedRound={requestedRound} />
    </>
  );
}
