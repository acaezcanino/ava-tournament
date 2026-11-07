"use client";
import { useState } from "react";
import { exportBackup, importBackup, MAX_BACKUP_BYTES } from "@/lib/event-export";
import type { PracticeEvent } from "@/lib/practice-event";
import { EventDownloads, downloadText } from "./EventDownloads";

export function PracticeBackup({
  event,
  onRestore,
  rawBackup,
}: {
  event: PracticeEvent | null;
  onRestore: (event: PracticeEvent) => void;
  rawBackup?: string;
}) {
  const [pending, setPending] = useState<PracticeEvent | null>(null),
    [error, setError] = useState("");
  const download = (extension: string, text: () => string, type: string) => {
    try {
      downloadText(`chess-event.${extension}`, text(), type);
      setError("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Backup could not be downloaded.");
    }
  };
  return (
    <section className="card noPrint">
      <h2>Backup and export</h2>
      <p>
        JSON restores a practice event in this browser. CSV and PGN files are for sharing results.
        These controls never import into the live database.
      </p>
      {rawBackup && (
        <button
          className="button secondary"
          onClick={() => download("raw-recovery.json", () => rawBackup, "application/json")}
        >
          Download unvalidated recovery data
        </button>
      )}
      {event && (
        <div className="row">
          <button
            className="button"
            onClick={() => download("json", () => exportBackup(event), "application/json")}
          >
            Download backup
          </button>
          <EventDownloads event={event} />
        </div>
      )}
      <label>
        Restore practice backup
        <input
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            setPending(null);
            setError("");
            if (!file) return;
            try {
              if (file.size > MAX_BACKUP_BYTES) throw new Error("Backup exceeds the 5 MB limit.");
              setPending(importBackup(await file.text()));
            } catch (error) {
              setError(error instanceof Error ? error.message : "Invalid backup.");
            }
            e.target.value = "";
          }}
        />
      </label>
      {pending && (
        <div className="notice">
          <p>
            Restore {pending.name}: {pending.players.length} players, {pending.matches.length}{" "}
            games? This replaces the current practice event. Download its backup first.
          </p>
          <button
            className="button"
            onClick={() => {
              onRestore(pending);
              setPending(null);
            }}
          >
            Confirm restore practice event
          </button>{" "}
          <button className="button secondary" onClick={() => setPending(null)}>
            Cancel restore
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
