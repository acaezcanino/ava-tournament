import Image from "next/image";
import Link from "next/link";

const FACTS = [
  { title: "100% physical", detail: "Real boards and halls" },
  { title: "Berger tables", detail: "Every pair plays once" },
  { title: "Organizer results", detail: "Entered by organizers only" },
  { title: "Clear scoring", detail: "Win 1, draw ½, loss 0" },
];

const STEPS = [
  { title: "Set up event", detail: "Name the tournament, venue and date." },
  { title: "Add players", detail: "Players join, or the organizer adds them." },
  { title: "Publish pairings", detail: "All rounds are generated once, round robin." },
  { title: "Run rounds", detail: "Play over the board, then the organizer enters results." },
  { title: "Final standings", detail: "Points, then Sonneborn–Berger, then wins." },
];

// Decorative pieces behind the hero: [glyph, left %, top %, size in rem].
const PIECES: [string, number, number, number][] = [
  ["♜", 8, 18, 6],
  ["♟", 20, 52, 5],
  ["♞", 30, 10, 5],
  ["♟", 42, 72, 6],
  ["♛", 60, 12, 5.5],
  ["♝", 72, 50, 5.5],
  ["♟", 84, 20, 5],
  ["♚", 91, 62, 6.5],
  ["♟", 6, 74, 6],
  ["♜", 66, 78, 6],
];

export default function HomePage() {
  return (
    <div className="landing">
      <section className="landingHero">
        <div className="heroArt" aria-hidden="true">
          <div className="heroBoard" />
          {PIECES.map(([glyph, left, top, size]) => (
            <span
              key={`${glyph}-${left}`}
              style={{ left: `${left}%`, top: `${top}%`, fontSize: `${size}rem` }}
            >
              {glyph}
              {"︎"}
            </span>
          ))}
        </div>

        <div className="heroContent">
          <div className="heroLockup">
            <Image
              className="heroLogo"
              src="/ava-logo.png"
              alt="AVA knight logo"
              width={128}
              height={128}
              priority
            />
            <h1>
              AVA<span>.uprb</span>
            </h1>
          </div>
          <p>The platform for in-person chess matchmaking.</p>
          <div className="heroActions">
            <Link className="button heroPrimary" href="/admin">
              Start a tournament
            </Link>
            <Link className="heroLink" href="/display">
              View venue display <span aria-hidden="true">→</span>
            </Link>
          </div>
          <Link className="heroJoin" href="/events">
            Join as a player
          </Link>
        </div>
      </section>

      <section className="factBar" aria-label="How AVA.uprb tournaments work">
        {FACTS.map((fact) => (
          <div key={fact.title}>
            <strong>{fact.title}</strong>
            <span>{fact.detail}</span>
          </div>
        ))}
      </section>

      <section className="howItWorks" id="how-it-works">
        <h2>How it works</h2>
        <ol className="stepper">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <span className="stepNumber" aria-hidden="true">
                {index + 1}
              </span>
              <strong>{step.title}</strong>
              <p>{step.detail}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
