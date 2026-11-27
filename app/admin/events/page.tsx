import type { Metadata } from "next";
import { EventsView } from "@/components/admin/views/EventsView";

export const metadata: Metadata = { title: "Ad events" };

export default function Page() {
  return <EventsView />;
}
