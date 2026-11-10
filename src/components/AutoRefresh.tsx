"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const REFRESH_SECONDS = 30;

/** Re-fetches the server-rendered page on a timer so an unattended hall screen stays current. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), REFRESH_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
