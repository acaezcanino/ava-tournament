import type { Metadata } from "next";
import Link from "next/link";
import { ClerkProvider, SignedIn, SignedOut, SignInButton, UserButton } from "@clerk/nextjs";
import { authConfigured } from "@/lib/db";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chess Round · Tournament Manager",
  description: "In-person round-robin chess tournaments, live standings, boards and results.",
};

function AuthControls() {
  if (!authConfigured) return <span className="statusPill">Demo mode</span>;
  return (
    <>
      <SignedOut>
        <SignInButton mode="modal">
          <button className="navButton">Sign in</button>
        </SignInButton>
      </SignedOut>
      <SignedIn>
        <UserButton />
      </SignedIn>
    </>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a className="skipLink" href="#main">
        Skip to content
      </a>
      <header className="nav">
        <Link href="/" className="brand">
          <span className="brandmark" aria-hidden="true">
            ♞
          </span>{" "}
          Chess Round<span className="brandDot">.</span>
        </Link>
        <nav aria-label="Primary">
          <Link href="/">Tournaments</Link>
          <Link href="/admin">Organizer</Link>
          <AuthControls />
        </nav>
      </header>
      <main id="main" className="main">
        {children}
      </main>
      <footer>
        Chess Round · In-person chess, online visibility. <span>Built for your club.</span>
      </footer>
    </>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {authConfigured ? (
          <ClerkProvider>
            <Shell>{children}</Shell>
          </ClerkProvider>
        ) : (
          <Shell>{children}</Shell>
        )}
      </body>
    </html>
  );
}
