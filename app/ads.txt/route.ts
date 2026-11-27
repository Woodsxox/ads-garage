import { adsenseClient, adsenseConfigured } from "@/lib/ads/policy";

/**
 * /ads.txt, which AdSense requires at the site root: it declares which ad sellers may sell this
 * site's ad space. Built from NEXT_PUBLIC_ADSENSE_CLIENT (`ca-pub-…`); `f08c47fec0942fa0` is
 * Google's fixed certification ID. Until a real publisher ID is set, the file does not exist.
 */
export const dynamic = "force-static";

export function GET() {
  if (!adsenseConfigured()) return new Response("Not found", { status: 404 });
  const publisher = adsenseClient().replace(/^ca-/, "");
  return new Response(`google.com, ${publisher}, DIRECT, f08c47fec0942fa0\n`, {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
