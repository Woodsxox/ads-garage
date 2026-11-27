import { publicApi } from "@/lib/account/session";

/**
 * First-party ad events, sent to the API (`POST /analytics/events`) for the admin dashboard.
 * Events are anonymous: no user, cookie or device id is sent. They are batched and sent every few
 * seconds, and when the page is hidden or closed.
 */

export type AdEventType = "impression" | "click" | "play" | "view_25" | "view_50" | "view_75" | "complete" | "engagement" | "step" | "conversion";

interface AdEvent {
  /** `website` for the labelled real-ad slots, `demo` for demo ads in the gallery, sandbox and lessons. */
  source: "website" | "demo";
  adId: string;
  type: AdEventType;
  detail?: string;
}

const MAX_BATCH = 50;
const queue: AdEvent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let listening = false;

function flush(): void {
  if (timer) clearTimeout(timer);
  timer = undefined;
  while (queue.length > 0) {
    const events = queue.splice(0, MAX_BATCH);
    // keepalive lets the request finish while the page unloads. Losing a count is acceptable.
    void publicApi("/analytics/events", { method: "POST", body: { events }, keepalive: true }).catch(() => undefined);
  }
}

/** When each ad was last counted as viewed, so a repeat within a moment is not counted twice. */
const lastView = new Map<string, number>();

export function track(event: AdEvent): void {
  if (typeof window === "undefined") return;
  if (event.type === "impression") {
    // React mounts components twice in development, and a slot can re-mount on navigation.
    const key = `${event.source}:${event.adId}`;
    const now = Date.now();
    if (now - (lastView.get(key) ?? 0) < 1500) return;
    lastView.set(key, now);
  }
  if (!listening) {
    listening = true;
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
  }
  queue.push(event);
  if (queue.length >= MAX_BATCH) flush();
  else timer ??= setTimeout(flush, 3000);
}

/**
 * Turns a demo ad's message (`click-cta`, `play`, `complete`, `step-2`, `slide-3`) into an event.
 * The `navigate` message is not counted: the click that caused it already was.
 */
export function trackDemoMessage(adId: string, type: "interaction" | "navigate", key: string): void {
  if (type !== "interaction") return;
  if (key === "click-cta") return track({ source: "demo", adId, type: "click" });
  if (key === "play") return track({ source: "demo", adId, type: "play" });
  if (key === "complete") return track({ source: "demo", adId, type: "complete" });
  if (/^step-\d{1,3}$/.test(key)) return track({ source: "demo", adId, type: "step", detail: key });
  if (/^slide-\d{1,3}$/.test(key)) return track({ source: "demo", adId, type: "engagement", detail: key });
}
