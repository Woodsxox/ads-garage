import type { Metadata } from "next";
import { OverviewView } from "@/components/admin/views/OverviewView";

export const metadata: Metadata = { title: "Overview" };

export default function Page() {
  return <OverviewView />;
}
