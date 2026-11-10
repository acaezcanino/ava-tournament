"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { TournamentFormat, TournamentSetup } from "@/lib/tournament";
import { TournamentSetupForm } from "./TournamentSetupForm";

/** Creates a live tournament and publishes its first pairings in one step. */
export function CreateTournament({ format }: { format?: TournamentFormat }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create(setup: TournamentSetup) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(setup),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
      // If pairing fails, the venue display still offers the Generate button.
      await fetch(`/api/admin/tournaments/${body.id}/generate`, { method: "POST" });
      router.push("/display");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
      setBusy(false);
    }
  }

  return (
    <>
      {error && (
        <div className="notice" role="status">
          {error}
        </div>
      )}
      <TournamentSetupForm busy={busy} format={format} onCreate={create} />
    </>
  );
}
