import type { Metadata } from "next";
import { PartnersView } from "@/components/admin/views/PartnersView";

export const metadata: Metadata = { title: "Ad partners" };

export default function Page() {
  return <PartnersView />;
}
