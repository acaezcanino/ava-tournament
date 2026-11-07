import type { Metadata } from "next";
import Link from "next/link";
import { ClerkProvider, SignedIn, SignedOut, SignInButton, UserButton } from "@clerk/nextjs";
import { authConfigured } from "@/lib/db";
import {SiteNavigation} from "@/components/SiteNavigation";
import "./globals.css";

export const metadata: Metadata = {
  title: {default:"AVA Tournament · Every round, in one place",template:"%s · AVA Tournament"},
  description: "Run in-person round-robin chess events. Find your pairing, follow standings, and record official results with AVA Tournament.",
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
      <header className="nav"><div className="appHeaderInner">
        <Link href="/" className="brand">
          <span className="brandMonogram" aria-hidden="true">A<span>V</span>A</span>
          <span className="brandWordmark"><span className="brandName">AVA<span className="brandDot">.</span></span><span className="brandSubtitle">TOURNAMENT</span></span>
        </Link>
        <nav aria-label="Primary" className="navLinks">
          <SiteNavigation/>
          <AuthControls />
        </nav>
      </div></header>
      <main id="main" className="main">
        {children}
      </main>
      <footer>
        <span><strong>AVA Tournament</strong> · Made for the games we play together.</span>
        <Link href="/start">How it works ↗</Link>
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
