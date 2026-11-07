import type { Metadata } from "next";
import { PracticeVenue } from "@/components/PracticeVenue";

export const metadata: Metadata = { title: "Practice venue display" };

export default function PracticeDisplayPage() {
  return <PracticeVenue />;
}
