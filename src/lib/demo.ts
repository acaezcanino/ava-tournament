import { generateRoundRobin, type Player, type Result, type RoundMatch } from "./tournament";

/** Preview-only sample data. It must always be presented as a preview, never as a live event. */
export const demoPlayers: Player[] = [
  { id: "1", name: "Alex Rivera", rating: 1620 },
  { id: "2", name: "María Torres", rating: 1550 },
  { id: "3", name: "Sofía Pérez", rating: 1470 },
  { id: "4", name: "Daniel Cruz", rating: 1510 },
  { id: "5", name: "Isabella López", rating: 1390 },
  { id: "6", name: "Mateo González", rating: 1460 },
  { id: "7", name: "Camila Ortiz", rating: null },
  { id: "8", name: "Lucas Santiago", rating: 1320 },
];

const baseMatches = generateRoundRobin(demoPlayers);

// Fixed, illustrative results (not real games) so the preview shows a room mid-event.
const demoResults: Result[] = ["1-0", "0-1", "1/2-1/2", "1-0", "0-1", "1-0", "1/2-1/2", "0-1"];

/**
 * Preview schedule as if round 3 started 22 minutes before `now`: rounds 1-2 finished, round 3
 * board 1 finished and boards 2+ in progress, later rounds untouched.
 */
export function demoMatchesAt(now: Date): RoundMatch[] {
  const started = new Date(now.getTime() - 22 * 60_000).toISOString();
  let n = 0;
  return baseMatches.map((m) => {
    if (m.round <= 2 || (m.round === 3 && m.board === 1))
      return { ...m, result: demoResults[n++ % demoResults.length], startedAt: started };
    if (m.round === 3) return { ...m, startedAt: started };
    return m;
  });
}

export const demoMatches = demoMatchesAt(new Date());
