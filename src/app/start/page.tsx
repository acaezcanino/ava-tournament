import Link from "next/link";

export default function StartPage() {
  return (
    <section className="adminLayout">
      <header className="pageIntro">
        <h1>How AVA works</h1>
        <p>
          Games are played on physical boards. AVA shows who is playing where, what comes next and
          who is leading.
        </p>
      </header>
      <div className="journeyGrid">
        <section className="journeyCard">
          <h2>I’m watching</h2>
          <p>
            Follow every board and see who is leading. No account needed. Open the venue display on
            a big screen for the whole room.
          </p>
          <Link className="button secondary" href="/#event">
            View the tournament
          </Link>
        </section>
        <section className="journeyCard">
          <h2>I’m playing</h2>
          <p>
            Choose your name to find your opponent, board and color. Join when registration opens,
            or ask your organizer to add you.
          </p>
          <Link className="button secondary" href="/#follow-player">
            Find my board
          </Link>
        </section>
        <section className="journeyCard">
          <h2>I’m organizing</h2>
          <p>
            Set up a round robin, publish the pairings, then start each round and record results
            from one screen.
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
        <h2>First time? Try a practice event</h2>
        <ol className="gettingStartedList">
          <li className="gettingStartedItem">
            <strong>Set up.</strong> Open <Link href="/practice">the practice workspace</Link> and
            save your event settings.
          </li>
          <li className="gettingStartedItem">
            <strong>Add players.</strong> Add sample players, then review and publish their
            pairings.
          </li>
          <li className="gettingStartedItem">
            <strong>Run the rounds.</strong> Start a round, then record each result from the
            physical game. Moves are optional.
          </li>
          <li className="gettingStartedItem">
            <strong>Show the room.</strong> Open the venue display, review standings and export a
            backup.
          </li>
        </ol>
        <p>
          Practice data stays in your browser and is labeled clearly. Official events require an
          approved organizer account and a connected database.
        </p>
      </section>
    </section>
  );
}
