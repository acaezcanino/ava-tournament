"use client";
import { useState } from "react";
import {
  exportPgn,
  exportScheduleCsv,
  exportStandingsCsv,
  type EventExportData,
} from "@/lib/event-export";

export function downloadText(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function EventDownloads({ event }: { event: EventExportData }) {
  const [error, setError] = useState("");
  function download(extension: string, content: () => string, type: string) {
    try {
      downloadText(`chess-event.${extension}`, content(), type);
      setError("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Download unavailable.");
    }
  }
  return (
    <div className="noPrint">
      <div className="row">
        <button
          className="button secondary"
          onClick={() =>
            download("standings.csv", () => exportStandingsCsv(event), "text/csv;charset=utf-8")
          }
        >
          Export standings CSV
        </button>
        <button
          className="button secondary"
          onClick={() =>
            download("schedule.csv", () => exportScheduleCsv(event), "text/csv;charset=utf-8")
          }
        >
          Export schedule CSV
        </button>
        <button
          className="button secondary"
          disabled={!event.matches.some((m) => m.result)}
          onClick={() => download("pgn", () => exportPgn(event), "application/x-chess-pgn")}
        >
          Export games PGN
        </button>
        <button className="button secondary" onClick={() => window.print()}>
          Print schedule and standings
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
