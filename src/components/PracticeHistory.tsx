"use client";
import { useState } from "react";
import {
  archivePracticeEvent,
  readPracticeArchive,
  type ArchivedPractice,
} from "@/lib/practice-archive";
import { practiceStatus, type PracticeEvent } from "@/lib/practice-event";

export function PracticeHistory({
  event,
  onStartNew,
  onRestore,
}: {
  event: PracticeEvent | null;
  onStartNew: () => void;
  onRestore: (event: PracticeEvent) => void;
}) {
  const [rows, setRows] = useState<ArchivedPractice[]>([]),
    [error, setError] = useState(""),
    [selected, setSelected] = useState(""),
    [review, setReview] = useState<"new" | "restore" | null>(null);
  const finished = event && ["completed", "cancelled"].includes(practiceStatus(event));
  const item = rows.find((row) => row.id === selected) ?? rows[0];
  return (
    <section className="card noPrint">
      <h2>Previous practice events</h2>
      <p>
        Local history keeps event records in this browser. Download JSON backups for a separate
        copy.
      </p>
      <div className="row">
        {finished && (
          <button className="button" onClick={() => setReview("new")}>
            Start another practice event
          </button>
        )}
        <button
          className="button secondary"
          onClick={() => {
            try {
              const items = readPracticeArchive(localStorage);
              setRows(items);
              setError(items.length ? "" : "No archived practice events in this browser yet.");
            } catch {
              setError("Local history could not be read. It has not been overwritten.");
            }
          }}
        >
          Load previous practice events
        </button>
      </div>
      {rows.length > 0 && (
        <>
          <label>
            Archived event
            <select value={item?.id ?? ""} onChange={(e) => setSelected(e.target.value)}>
              {rows.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.event.name} · {new Date(row.at).toLocaleString()}
                </option>
              ))}
            </select>
          </label>
          <button className="button secondary" onClick={() => setReview("restore")}>
            Review archived event
          </button>
        </>
      )}
      {review && (
        <div className="notice">
          <p>
            {review === "new"
              ? "Keep this event in local history and start a new one?"
              : `Restore ${item?.event.name}? The current event will be saved to local history first.`}
          </p>
          <button
            className="button"
            onClick={() => {
              try {
                if (review === "restore" && !item) throw new Error("Choose an archived event.");
                if (event) setRows(archivePracticeEvent(localStorage, event));
                if (review === "new") onStartNew();
                else if (item) onRestore(item.event);
                setReview(null);
                setError("");
              } catch (error) {
                setError(
                  `${error instanceof Error ? error.message : "History could not be saved."} The current event was not cleared. Download a backup before continuing.`,
                );
              }
            }}
          >
            {review === "new" ? "Save to history and start new" : "Confirm restore archived event"}
          </button>{" "}
          <button className="button secondary" onClick={() => setReview(null)}>
            Stay with current event
          </button>
        </div>
      )}
      {error && <p role="status">{error}</p>}
    </section>
  );
}
