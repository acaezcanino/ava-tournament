import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CreatePage } from "@/components/CreatePage";
import type { TournamentFormat } from "@/lib/tournament";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Create · AVA.uprb" };

const SYSTEMS: Record<string, { format: TournamentFormat; label: string }> = {
  swiss: { format: "swiss", label: "Swiss system" },
  "round-robin": { format: "round_robin", label: "Round robin" },
};

export default async function CreateFormatPage({
  params,
}: {
  params: Promise<{ format: string }>;
}) {
  const { format } = await params;
  if (!Object.hasOwn(SYSTEMS, format)) notFound();
  const system = SYSTEMS[format];
  return <CreatePage format={system.format} title={system.label} />;
}
