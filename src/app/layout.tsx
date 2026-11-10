import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Hanken_Grotesk } from "next/font/google";
import { ClerkProvider, Show, SignInButton, UserButton } from "@clerk/nextjs";
import { CreateMenu } from "@/components/CreateMenu";
import { authConfigured } from "@/lib/db";
import "./globals.css";

const hankenGrotesk = Hanken_Grotesk({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AVA.uprb · In-person chess tournaments",
  description: "In-person round-robin chess tournaments, standings, boards and results.",
};

function AuthControls() {
  if (!authConfigured) {
    return (
      <Link className="navButton" href="/admin">
        Sign in / Organizer
      </Link>
    );
  }
  return (
    <Suspense>
      <Show when="signed-out">
        <SignInButton mode="modal" forceRedirectUrl="/display">
          <button className="navButton">Sign in / Organizer</button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </Suspense>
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
          <Image className="brandLogo" src="/ava-logo.png" alt="" width={36} height={36} priority />
          <span>
            AVA<span className="brandAccent">.uprb</span>
          </span>
        </Link>
        <nav aria-label="Primary">
          <Link href="/events">Events</Link>
          <Link href="/events?tab=standings">Standings</Link>
          <Link href="/display">Venue Display</Link>
          <Link href="/">How it Works</Link>
        </nav>
        <div className="navActions">
          <CreateMenu />
          <AuthControls />
        </div>
      </header>
      <main id="main" className="main">
        {children}
      </main>
      <footer>
        <span>© 2026 AVA.uprb. All rights reserved.</span>
        <nav className="footerLinks" aria-label="Footer">
          <a href="https://handbook.fide.com/" target="_blank" rel="noreferrer">
            FIDE Regulations
          </a>
          <a href="https://arb.fide.com/" target="_blank" rel="noreferrer">
            Arbiter Documentation
          </a>
          <Link href="/">Privacy</Link>
          <Link href="/">Support</Link>
        </nav>
      </footer>
    </>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={hankenGrotesk.variable}>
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
