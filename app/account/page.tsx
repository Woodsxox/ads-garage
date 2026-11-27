import type { Metadata } from "next";
import { AccountView } from "@/components/account/AccountView";

export const metadata: Metadata = {
  title: "Account",
  description: "Sign in or create your Ads Garage account, and see your plan.",
  robots: { index: false },
};

export default function AccountPage() {
  return <AccountView />;
}
