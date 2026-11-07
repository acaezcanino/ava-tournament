"use client";
import Link from "next/link";
import { SignInButton, useAuth } from "@clerk/nextjs";

/** Only mounted when Clerk is configured and the server admin gate denied access. */
export function OrganizerAccess() {
  const { isSignedIn, isLoaded } = useAuth();
  return (
    <section className="adminLayout">
      <div className="eyebrow">ORGANIZER ACCESS</div>
      <h1>Organizer account required</h1>
      <div className="card">
        <p>
          {isSignedIn
            ? "Your account is not approved to manage this event. Ask the event owner to grant organizer access."
            : "Sign in with the account approved by the event owner to manage players, pairings and official results."}
        </p>
        {isLoaded && !isSignedIn && (
          <SignInButton mode="modal">
            <button className="button">Sign in as organizer</button>
          </SignInButton>
        )}{" "}
        <Link className="button secondary" href="/">
          View the public tournament
        </Link>
        <p>
          Want to learn the workflow first?{" "}
          <Link href="/practice">Try a practice event without an account</Link>.
        </p>
      </div>
    </section>
  );
}
