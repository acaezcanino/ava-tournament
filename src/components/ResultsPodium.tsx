import Link from "next/link";
import type { StandingsRow } from "@/lib/tournament";
import { LeftBadge } from "./shared";

const METALS = [
  { main: "#f5b72e", shade: "#e09b1a", light: "#ffe08a" },
  { main: "#cfc7b5", shade: "#b3ab98", light: "#ece7da" },
  { main: "#f47a3c", shade: "#d9602a", light: "#ffb48a" },
];
const PLACE_NAMES = ["First", "Second", "Third"];
const CONFETTI_COLORS = ["#2ee6a8", "#f5b72e", "#e0115f", "#1a8fd6", "#7b2fa8", "#ffffff"];

// Fixed, not random, so the server and browser render the same page.
const CONFETTI = Array.from({ length: 70 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i * 0.37) % 6,
  duration: 5 + ((i * 13) % 5),
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
}));
const RIBBONS = [
  { left: 34, delay: 0.5, color: "#2ee6a8" },
  { left: 66, delay: 2.5, color: "#e0115f" },
  { left: 12, delay: 4, color: "#7b2fa8" },
  { left: 88, delay: 1.5, color: "#1a8fd6" },
];
const LEAVES = [
  [46, 150, -20],
  [32, 128, -40],
  [24, 102, -60],
  [22, 76, -80],
  [28, 52, -100],
];

function Trophy({ tier }: { tier: number }) {
  const { main, shade, light } = METALS[tier];
  const handle = "M60 44H36c-4 40 12 62 36 66";
  return (
    <svg className="trophy" viewBox="0 0 200 228" aria-hidden="true">
      {tier === 0 &&
        [false, true].map((mirrored) => (
          <g key={String(mirrored)} transform={mirrored ? "matrix(-1 0 0 1 200 0)" : undefined}>
            <path d="M74 168C30 150 14 100 28 44" fill="none" stroke="#1f9d55" strokeWidth="4" />
            {LEAVES.map(([x, y, angle]) => (
              <ellipse
                key={y}
                cx={x}
                cy={y}
                rx="13"
                ry="6"
                fill="#2fbf71"
                transform={`rotate(${angle} ${x} ${y})`}
              />
            ))}
          </g>
        ))}
      <path d={handle} fill="none" stroke={main} strokeWidth="11" strokeLinecap="round" />
      <path
        d={handle}
        fill="none"
        stroke={main}
        strokeWidth="11"
        strokeLinecap="round"
        transform="matrix(-1 0 0 1 200 0)"
      />
      <path d="M56 24h88v56c0 34-20 56-44 56S56 114 56 80z" fill={main} />
      <path d="M100 24h44v56c0 34-20 56-44 56z" fill={shade} />
      <circle cx="74" cy="48" r="8" fill={light} />
      <rect x="50" y="16" width="100" height="14" rx="7" fill={light} />
      <rect x="90" y="134" width="20" height="34" fill={shade} />
      <rect x="76" y="164" width="48" height="12" rx="6" fill={main} />
      <rect x="62" y="176" width="76" height="38" rx="6" fill="#7a4a2c" />
      <rect x="84" y="188" width="32" height="14" rx="7" fill={light} />
      <rect x="54" y="212" width="92" height="12" rx="4" fill="#5f3a22" />
    </svg>
  );
}

const winRate = (row: StandingsRow) =>
  row.played ? `${Math.round((row.wins / row.played) * 100)}%` : "–";

/** Top three players on a podium, with confetti. A tie shares the same trophy. */
export function ResultsPodium({ title, rows }: { title: string; rows: StandingsRow[] }) {
  return (
    <section className="results">
      <div className="confetti" aria-hidden="true">
        {CONFETTI.map((piece, i) => (
          <span
            key={i}
            style={{
              left: `${piece.left}%`,
              background: piece.color,
              animationDelay: `${piece.delay}s`,
              animationDuration: `${piece.duration}s`,
            }}
          />
        ))}
        {RIBBONS.map((ribbon) => (
          <svg
            key={ribbon.left}
            className="ribbon"
            viewBox="0 0 40 200"
            style={{ left: `${ribbon.left}%`, animationDelay: `${ribbon.delay}s` }}
          >
            <path
              d="M20 0c22 30-22 60 0 90s-22 60 0 110"
              fill="none"
              stroke={ribbon.color}
              strokeWidth="9"
            />
          </svg>
        ))}
      </div>

      <h1>{title}</h1>

      <ol className="podium">
        {rows.slice(0, 3).map((row, index) => (
          <li key={row.player.id} className={`podiumSpot spot${index + 1}`}>
            <Trophy tier={Math.min(row.place, 3) - 1} />
            <h2>
              <span className="srOnly">{PLACE_NAMES[Math.min(row.place, 3) - 1]} place: </span>
              {row.player.name}
              {row.player.left && <LeftBadge />}
            </h2>
            <dl>
              <div>
                <dt>Points</dt>
                <dd>{row.points}</dd>
              </div>
              <div>
                <dt>Games played</dt>
                <dd>{row.played}</dd>
              </div>
              <div>
                <dt>Win rate</dt>
                <dd>{winRate(row)}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ol>

      <Link className="heroLink resultsLink" href="/events?tab=standings">
        View full standings <span aria-hidden="true">→</span>
      </Link>
    </section>
  );
}
