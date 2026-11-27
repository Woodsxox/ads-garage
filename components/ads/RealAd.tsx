"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { adPlaceholdersEnabled, adsenseClient, adsenseConfigured, isLiveAdRoute } from "@/lib/ads/policy";
import { track } from "@/lib/analytics/track";
import { useViewedOnce } from "@/lib/analytics/use-viewed";

type RealAdFormat = "auto" | "rectangle" | "horizontal" | "vertical" | "fluid";

type RealAdProps = {
  slot: string;
  /**
   * Which labelled placement this is, for example `home-banner`. Views are counted under this name
   * on the admin dashboard. Lower-case letters, digits and hyphens.
   */
  placement: string;
  format?: RealAdFormat;
  responsive?: boolean;
  layout?: "in-article";
  className?: string;
  minHeight?: number;
};

/**
 * Live AdSense unit. Allowed routes are listed in `lib/ads/policy.ts`.
 * Do not pass an animate prop — it does not exist and must not exist.
 * Renders nothing until a real publisher ID is configured.
 */
export function RealAd({
  slot,
  placement,
  format = "auto",
  responsive = true,
  layout,
  className,
  minHeight = 280,
}: RealAdProps) {
  const pathname = usePathname();
  const pushed = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const allowed = isLiveAdRoute(pathname);
  const configured = adsenseConfigured();
  const placeholder = !configured && adPlaceholdersEnabled();

  // Count a view when the slot has been at least half on screen for a second. Clicks happen inside
  // the ad network's frame, which this page cannot see; they come from the network's own reports.
  useViewedOnce(box, allowed && (configured || placeholder), () => track({ source: "website", adId: placement, type: "impression" }));

  useEffect(() => {
    if (!allowed || !configured) return;
    if (pushed.current) return;
    pushed.current = true;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // A thrown adsbygoogle error must never break the page.
    }
  }, [allowed, configured]);

  if (!allowed) {
    if (process.env.NODE_ENV !== "production") {
      throw new Error(
        `RealAd mounted on ${pathname}. Live ads are only allowed on the routes in lib/ads/policy.ts. Use a demo ad here.`,
      );
    }
    return null;
  }

  if (placeholder) {
    return (
      <div
        ref={box}
        className={`grid place-items-center border border-dashed border-hazard/40 bg-hazard/[0.04] p-4 text-center ${className ?? ""}`}
        style={{ minHeight }}
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.04em] text-chalk/55">
          Ad slot · {placement}
          <span className="mt-1 block normal-case tracking-normal text-chalk/40">Test placeholder. AdSense isn&rsquo;t set up yet.</span>
        </p>
      </div>
    );
  }

  if (!configured) return null;

  return (
    <div ref={box} className={className} style={{ minHeight }}>
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={adsenseClient()}
        data-ad-slot={slot}
        data-ad-format={format}
        {...(layout ? { "data-ad-layout": layout } : {})}
        data-full-width-responsive={responsive ? "true" : "false"}
      />
    </div>
  );
}
