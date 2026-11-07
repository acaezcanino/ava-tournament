import Link from "next/link";

export default function StartPage() {
  return (
    <section className="adminLayout">
      <div className="eyebrow">GET STARTED</div>
      <h1>What brings you to the tournament?</h1>
      <p>
        Games happen on physical chessboards. This website shows the schedule and results, and helps
        organizers run the event.
      </p>
      <div className="formGrid">
        <section className="card">
          <h2>I’m watching</h2>
          <p>
            Browse pairings, results and standings. Choose a pool to follow its competition. No
            account is needed to watch.
          </p>
          <Link className="button" href="/#event">
            View the tournament
          </Link>
        </section>
        <section className="card">
          <h2>I’m playing</h2>
          <p>
            Open the tournament and choose your name under “Follow a player” to find your next
            opponent, board and color. If registration is open, use “Sign in to join,” or ask the
            organizer to add you.
          </p>
          <Link className="button" href="/#event">
            Find my next opponent
          </Link>
        </section>
        <section className="card">
          <h2>I’m organizing</h2>
          <p>
            Set up the event, add players, publish the fixed schedule, then enter results from the
            physical games. You can try the practice dashboard without an account.
          </p>
          <Link className="button" href="/admin">
            Open organizer dashboard
          </Link>
          <p>
            <Link href="/practice">Try a practice event without an account</Link>
          </p>
        </section>
      </div>
      <section className="card">
        <h2>First time? Try a practice event</h2>
        <ol>
          <li>Open the organizer dashboard and save your event settings.</li>
          <li>Add sample players, then review and publish their pairings.</li>
          <li>Play on physical boards and record a win or draw. Move recording is optional.</li>
          <li>Preview the public page, check the standings and download a backup.</li>
        </ol>
        <p>
          Practice data stays in your browser and is labeled clearly. Official events require an
          approved organizer account and a connected database.
        </p>
      </section>
    </section>
  );
}
