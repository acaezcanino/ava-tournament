import Link from "next/link";

export default function StartPage() {
  return (
    <section className="adminLayout">
      <header className="pageIntro"><div className="eyebrow">WELCOME TO AVA</div>
      <h1>A place for every player.</h1>
      <p>
        Play together, stay in the loop. Choose your path below. Games take place on physical boards; AVA keeps the event organized.
      </p></header>
      <div className="journeyGrid">
        <section className="journeyCard">
          <span className="journeyIndex" aria-hidden="true">01 / WATCH</span>
          <h2>I’m watching</h2>
          <p>
            Follow every round and see who is leading. No account needed.
          </p>
          <Link className="button secondary" href="/#pairings">
            View the tournament
          </Link>
        </section>
        <section className="journeyCard">
          <span className="journeyIndex" aria-hidden="true">02 / PLAY</span>
          <h2>I’m playing</h2>
          <p>
            Choose your name to find your opponent, board and color. Join when registration opens, or ask your organizer to add you.
          </p>
          <Link className="button secondary" href="/#follow-player">
            Find my next opponent
          </Link>
        </section>
        <section className="journeyCard">
          <span className="journeyIndex" aria-hidden="true">03 / ORGANIZE</span>
          <h2>I’m organizing</h2>
          <p>
            From the first registration to the final result. Set up a round robin and keep your club moving.
          </p>
          <Link className="button" href="/admin">
            Open organizer dashboard
          </Link>
          <p>
            <Link href="/practice">Try a practice event without an account</Link>
          </p>
        </section>
      </div>
      <section className="workspaceSection">
        <div className="sectionLabel">YOUR FIRST EVENT</div>
        <h2>First time? Try a practice event</h2>
        <ol className="gettingStartedList">
          <li className="gettingStartedItem"><strong>Set the scene.</strong> Open <Link href="/practice">the practice workspace</Link> and save your event settings.</li>
          <li className="gettingStartedItem"><strong>Bring the players.</strong> Add sample players, then review and publish their pairings.</li>
          <li className="gettingStartedItem"><strong>Keep score.</strong> Record a win or draw from a physical game. Moves are optional.</li>
          <li className="gettingStartedItem"><strong>Share the story.</strong> Preview the public page, review standings and export a backup.</li>
        </ol>
        <p>
          Practice data stays in your browser and is labeled clearly. Official events require an
          approved organizer account and a connected database.
        </p>
      </section>
    </section>
  );
}
