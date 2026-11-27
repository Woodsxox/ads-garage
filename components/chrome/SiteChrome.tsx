"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AdSenseLoader } from "@/components/ads/AdSenseLoader";
import { Loader } from "@/components/chrome/Loader";
import { PageTransitionProvider } from "@/components/chrome/PageTransition";
import { PillNav } from "@/components/chrome/PillNav";
import { SiteHeader } from "@/components/chrome/SiteHeader";
import { SmoothScroll } from "@/components/chrome/SmoothScroll";

/** Sections that bring their own shell and must not get the public site's header, transitions or ads. */
const OWN_SHELL = ["/admin"];

export function hasOwnShell(pathname: string | null): boolean {
  return OWN_SHELL.some((prefix) => pathname === prefix || pathname?.startsWith(`${prefix}/`));
}

/**
 * The public site's chrome: ad loader, smooth scroll, loader, header, footer and floating nav. The
 * admin dashboard opts out here, so moving it to its own app later means deleting one entry.
 * The footer is a Server Component, so the layout renders it and passes it in.
 */
export function SiteChrome({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  if (hasOwnShell(usePathname())) return <>{children}</>;
  return (
    <PageTransitionProvider>
      <AdSenseLoader />
      <SmoothScroll />
      <Loader />
      <SiteHeader />
      <main id="main" className="flex-1 pt-20">
        {children}
      </main>
      {footer}
      <PillNav />
    </PageTransitionProvider>
  );
}
