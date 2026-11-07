"use client";
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="card">
      <h1>The tournament could not be loaded</h1>
      <p>
        Check your connection and try again. A failed page load does not confirm whether your last
        save succeeded; review the recorded result before resubmitting.
      </p>
      <button className="button" onClick={reset}>
        Try loading again
      </button>
    </section>
  );
}
