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
}: {
  exists: boolean;
  ready: boolean;
  published: boolean;
  remaining: number;
  cancelled?: boolean;
}) {
  if (cancelled)
    return (
      <section className="card noPrint">
        <h2>Event closed</h2>
        <p>
          This event is cancelled. Review or export its preserved records, then start the next
          event.
        </p>
      </section>
    );
  const step = !exists ? 0 : !published ? (ready ? 2 : 1) : remaining > 0 ? 3 : 4;
  return (
    <section className="card noPrint" aria-label="Organizer progress">
      <h2>Your next step</h2>
      <ol className="setupSteps">
        {labels.map((label, index) => (
          <li key={label} aria-current={step === index ? "step" : undefined}>
            <span>{index + 1}</span> {label}
          </li>
        ))}
      </ol>
      <p>{guidance[step]}</p>
    </section>
  );
}
