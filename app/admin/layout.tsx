import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import "./admin.css";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin — Ads Garage" },
  robots: { index: false, follow: false },
};

/** The admin dashboard. It has its own shell; the public site's chrome skips `/admin` (see SiteChrome). */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="admin-root flex min-h-svh w-full flex-1 flex-col">
      <AdminShell>{children}</AdminShell>
    </div>
  );
}
