"use client";
import { useState } from "react";

export type ActivityRow = {
  id: string;
  at: string;
  action: string;
  description: string;
  editor?: string;
};
export function EventActivity({ rows }: { rows: ActivityRow[] }) {
  if (!rows.length) return null;
  return (
    <section className="card noPrint">
      <h2>Event activity</h2>
      <ol>
        {[...rows]
          .sort((a, b) => b.at.localeCompare(a.at))
          .slice(0, 50)
          .map((row) => (
            <li key={row.id}>
              {row.description}{" "}
              <span className="small">
                {new Date(row.at).toLocaleString()}
                {row.editor ? ` · ${row.editor}` : ""}
              </span>
            </li>
          ))}
      </ol>
    </section>
  );
}
export function CancelEvent({
  status,
  reason,
  busy = false,
  onCancel,
}: {
  status: string;
  reason?: string | null;
  busy?: boolean;
  onCancel: (reason: string) => boolean | Promise<boolean>;
}) {
  const [open, setOpen] = useState(false),
    [text, setText] = useState(""),
    [review, setReview] = useState(false),
    [error, setError] = useState("");
  if (status === "cancelled")
    return (
      <div className="notice" role="status">
        <strong>Event cancelled.</strong> {reason} Existing pairings and results are kept as a
        read-only record.
      </div>
    );
  if (!["registration", "active"].includes(status)) return null;
  return (
    <section className="card noPrint">
      <h2>Event controls</h2>
      <p>
        If this event cannot continue, cancel it with a reason. Existing players, pairings and
        results will be kept.
      </p>
      {!open ? (
        <button className="button secondary" onClick={() => setOpen(true)}>
          Cancel event
        </button>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            if (text.trim().length < 5) {
              setError("Explain cancellation in at least 5 characters.");
              return;
            }
            if (!review) {
              setReview(true);
              return;
            }
            try {
              if (await onCancel(text.trim())) setOpen(false);
            } catch (error) {
              setError(error instanceof Error ? error.message : "Cancellation failed.");
            }
          }}
        >
          <label>
            Reason for cancellation
            <input
              required
              minLength={5}
              maxLength={500}
              disabled={busy || review}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          {review && (
            <p role="alert">
              Cancel this event and stop further result entry? Reason: {text}. Its history will
              remain available.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="button danger" disabled={busy}>
            {review ? "Confirm event cancellation" : "Review cancellation"}
          </button>{" "}
          <button
            className="button secondary"
            type="button"
            disabled={busy}
            onClick={() => {
              setOpen(false);
              setReview(false);
            }}
          >
            Keep event open
          </button>
        </form>
      )}
    </section>
  );
}
