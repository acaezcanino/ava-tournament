import type { Metadata } from "next";
import { CreatePage } from "@/components/CreatePage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Create · AVA.uprb" };

export default function CreateIndexPage() {
  return <CreatePage title="New tournament" />;
}
