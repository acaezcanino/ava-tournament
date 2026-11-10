import Image from "next/image";
import Link from "next/link";

const FACTS = [
  { title: "100% Physical", detail: "Real boards & halls" },
  { title: "Berger Tables", detail: "Fair color rotations" },
  { title: "Organizer Results", detail: "Entered by organizers only" },
  { title: "Clear Scoring", detail: "Win 1, draw ½, loss 0" },
];

export default function HomePage() {
  return (
    <div className="landing">
      <section className="landingHero">
        <div className="heroArt" aria-hidden="true" />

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
            <Link className="button heroPrimary" href="/create">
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
    </div>
  );
}
