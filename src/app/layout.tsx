import type { Metadata } from "next";
import { Hanken_Grotesk } from "next/font/google";
import Link from "next/link";
import { ClerkProvider, SignedIn, SignedOut, SignInButton, UserButton } from "@clerk/nextjs";
import { authConfigured } from "@/lib/db";
import { SiteNavigation } from "@/components/SiteNavigation";
import "./globals.css";
import "./organizer.css";

const sans = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: { default: "AVA Tournament", template: "%s | AVA Tournament" },
  description:
    "Run in-person round-robin chess events. Find your board, follow the standings and record official results.",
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
        <div className="appHeaderInner">
          <Link href="/" className="brand">
            <span className="brandMark" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            <span className="brandName">
              AVA <span>Tournament</span>
            </span>
          </Link>
          <nav aria-label="Primary" className="navLinks">
            <SiteNavigation />
            <AuthControls />
          </nav>
        </div>
      </header>
      <main id="main" className="main">
        {children}
      </main>
      <footer>
        <div className="footerInner">
          <span>AVA Tournament for in-person round-robin chess</span>
          <Link href="/start">How it works</Link>
        </div>
      </footer>
    </>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable}>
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
