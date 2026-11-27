import type { Metadata } from "next";
import { WebsiteAdsView } from "@/components/admin/views/WebsiteAdsView";

export const metadata: Metadata = { title: "Website ads" };

export default function Page() {
  return <WebsiteAdsView />;
}
