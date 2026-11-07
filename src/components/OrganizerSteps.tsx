import type { ReactNode } from "react";
import type { schedulePreview } from "@/lib/event-settings";

const targets = ["setup", "roster", "publish", "results", "review"];
const labels = [
  "Set up event",
  "Add players",
  "Publish pairings",
  "Record results",
  "Review and export",
];
const guidance = [
  "Start with an event name, capacity and number of pools, then save the settings.",
  "Add participants, or use sample players to try the workflow. Groups are balanced automatically.",
  "Review the pool sizes and game count, save any changes, then publish the schedule. The roster locks at publication.",
  "Enter each result from the physical game sheet. Recording chess moves is optional.",
  "Check the final standings, review any corrections and export a backup or results file.",
];
export function OrganizerSteps({
  exists,
  ready,
  published,
  remaining,
  cancelled = false,
  settingsDirty = false,
}: {
  exists: boolean;
  ready: boolean;
  published: boolean;
  remaining: number;
  cancelled?: boolean;
  settingsDirty?: boolean;
}) {
  if (cancelled)
    return (
      <section className="card noPrint">
        <h2>Event closed</h2>
        <p>
          This event is cancelled. Review or export its preserved records, then start the next
          event.
        </p>
        <a className="button" href="#organizer-review">Review preserved records</a>
      </section>
    );
  const step = !exists || settingsDirty ? 0 : !published ? (ready ? 2 : 1) : remaining > 0 ? 3 : 4;
  return (
    <section className="card noPrint" aria-label="Organizer progress">
      <h2>Your next step</h2>
      <ol className="setupSteps">
        {labels.map((label, index) => (
          <li key={label} aria-current={step === index ? "step" : undefined}>
            {!exists && index > 0 ? (
              <><span>{index + 1}</span> {label}</>
            ) : (
              <a href={`#organizer-${targets[index]}`}><span>{index + 1}</span> {label}</a>
            )}
          </li>
        ))}
      </ol>
      <p>{guidance[step]}</p>
      <a className="button" href={`#organizer-${targets[step]}`}>{labels[step]}</a>
    </section>
  );
}
/** Native anchor targets keep all stage contents mounted while navigating. */
export function OrganizerStage({
  stage, title, children,
}: { stage: number; title: string; children: ReactNode }) {
  return (
    <section id={`organizer-${targets[stage - 1]}`} className="organizerStage" tabIndex={-1}
      aria-labelledby={`organizer-heading-${stage}`}>
      <h2 id={`organizer-heading-${stage}`} className="stageHeading"><span>{stage}</span> {title}</h2>
      {children}
    </section>
  );
}

export function PublishReview({ preview, poolCount, busy = false, onConfirm, onCancel }: {
  preview: ReturnType<typeof schedulePreview>;
  poolCount: number;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="notice" role="alert">
      <p>Publish {preview.games} games across {poolCount} pool(s)? Player assignments and event settings will be locked.</p>
      {preview.pools.map((pool) => <p key={pool.number}>{pool.name}: {pool.players.length} players · {pool.games} games · {pool.rounds} rounds</p>)}
      <button type="button" className="button" disabled={busy} onClick={onConfirm}>Confirm publish schedule</button>{" "}
      <button type="button" className="button secondary" disabled={busy} onClick={onCancel}>Cancel</button>
    </div>
  );
}
