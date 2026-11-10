import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card empty" style={{ marginTop: 60 }}>
      <h2>Tournament not found</h2>
      <p>That page does not exist, or the tournament has been removed.</p>
      <Link className="button" href="/events">
        Back to tournaments
      </Link>
    </div>
  );
}
