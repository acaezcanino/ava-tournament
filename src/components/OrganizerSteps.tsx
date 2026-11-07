import type { ReactNode } from "react";
import type { schedulePreview } from "@/lib/event-settings";

const targets = ["setup", "roster", "publish", "rounds", "review"];
const labels = [
  "Set up event",
  "Add players",
  "Publish pairings",
  "Run rounds",
  "Finish and export",
];
const guidance = [
  "Name the event, set the number of players and pools, then save the settings.",
  "Add the players, or use sample players to try the workflow. Pools are balanced for you.",
  "Check the pool sizes and game count, then publish. The roster locks when you publish.",
  "Start each round, then record every board as it finishes.",
  "Check the final standings, fix anything that is wrong and export a backup.",
];

/** Returns a message when another player already has this name, ignoring case and spacing. */
export function duplicateNameMessage(players: { name: string }[], name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const key = trimmed.toLowerCase();
  return players.some((p) => p.name.trim().toLowerCase() === key)
    ? `${trimmed} is already on the list. Add a middle initial so boards stay clear.`
    : null;
}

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
        <a className="button" href="#organizer-review">
          Review preserved records
        </a>
      </section>
    );
  const step = !exists || settingsDirty ? 0 : !published ? (ready ? 2 : 1) : remaining > 0 ? 3 : 4;
  return (
    <section className="organizerSteps noPrint" aria-label="Organizer progress">
      <ol className="stepper">
        {labels.map((label, index) => {
          const state = index < step ? "done" : index === step ? "current" : "upcoming";
          const body = (
            <>
              <span className="stepNumber" aria-hidden="true">
                {state === "done" ? "✓" : index + 1}
              </span>
              <span className="stepLabel">{label}</span>
              <span className="stepState">
                {state === "done" ? " (done)" : state === "current" ? " (current step)" : ""}
              </span>
            </>
          );
          return (
            <li key={label} data-state={state} aria-current={step === index ? "step" : undefined}>
              {!exists && index > 0 ? body : <a href={`#organizer-${targets[index]}`}>{body}</a>}
            </li>
          );
        })}
      </ol>
      <div className="stepGuide">
        <p>{guidance[step]}</p>
        {step !== 3 && (
          <a className="button" href={`#organizer-${targets[step]}`}>
            {labels[step]}
          </a>
        )}
      </div>
    </section>
  );
}
/** Secondary tools sit together, low on the page, so the round loop stays in front. */
export function MoreTools({
  title = "More tools",
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <section className="moreTools noPrint" aria-label={title}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

/** One quiet line that expands to the setup stages once pairings are published. */
export function SetupRecap({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="setupRecap noPrint">
      <summary>{summary}</summary>
      {children}
    </details>
  );
}

/** Native anchor targets keep all stage contents mounted while navigating. */
export function OrganizerStage({
  stage,
  title,
  children,
}: {
  stage: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      id={`organizer-${targets[stage - 1]}`}
      className="organizerStage"
      tabIndex={-1}
      aria-labelledby={`organizer-heading-${stage}`}
    >
      <h2 id={`organizer-heading-${stage}`} className={stage === 4 ? "srOnly" : "stageHeading"}>
        <span>{stage}</span> {title}
      </h2>
      {children}
    </section>
  );
}

export function PublishReview({
  preview,
  poolCount,
  busy = false,
  onConfirm,
  onCancel,
}: {
  preview: ReturnType<typeof schedulePreview>;
  poolCount: number;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="notice" role="alert">
      <p>
        Publish {preview.games} games across {poolCount} {poolCount === 1 ? "pool" : "pools"}?
        Player assignments and event settings will be locked.
      </p>
      {preview.pools.map((pool) => (
        <p key={pool.number}>
          {pool.name}: {pool.players.length} players, {pool.games} games, {pool.rounds} rounds.
        </p>
      ))}
      <button type="button" className="button" disabled={busy} onClick={onConfirm}>
        Confirm publish schedule
      </button>{" "}
      <button type="button" className="button secondary" disabled={busy} onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
