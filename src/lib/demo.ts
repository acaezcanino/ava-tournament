import { generateRoundRobin, type Player } from "./tournament";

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

export const demoMatches = generateRoundRobin(demoPlayers);
