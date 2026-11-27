"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

/**
 * The admin's animated avatar. Drop a Lottie export at `public/admin/avatar.json` and it plays
 * here. Until that file exists, the brand's block figure (public/logo) idles with a gentle CSS
 * bob instead. Both stay still for visitors who prefer reduced motion.
 */
const LOTTIE_URL = "/admin/avatar.json";

/**
 * One request per page load, shared by every avatar on screen. Resolves to the animation, or null
 * when the file isn't there (the usual case until someone adds it).
 */
let animationRequest: Promise<object | null> | null = null;
function loadAnimationData(): Promise<object | null> {
  animationRequest ??= fetch(LOTTIE_URL)
    .then(async (response) => {
      if (!response.ok || !response.headers.get("content-type")?.includes("json")) {
        // Release the unused error page instead of leaving the response open.
        await response.body?.cancel();
        return null;
      }
      return (await response.json()) as object;
    })
    .catch(() => null);
  return animationRequest;
}

export function SumoAvatar({ size = 96, className = "" }: { size?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"figure" | "lottie">("figure");

  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | undefined;
    (async () => {
      const animationData = await loadAnimationData();
      if (!animationData || cancelled) return;
      // The light player renders SVG only and never evaluates expressions in the file.
      const { default: lottie } = await import("lottie-web/build/player/lottie_light");
      if (cancelled || !box.current) return;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const animation = lottie.loadAnimation({ container: box.current, renderer: "svg", loop: !still, autoplay: !still, animationData });
      destroy = () => animation.destroy();
      setMode("lottie");
    })().catch(() => undefined);
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, []);

  const figureHeight = Math.round(size * 0.86);
  return (
    <div className={`relative shrink-0 ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      <div ref={box} className="absolute inset-0" />
      {mode === "figure" && (
        <>
          <span
            className="admin-avatar-shadow absolute bottom-[3%] left-1/2 h-[7%] w-[46%] -translate-x-1/2 rounded-[50%] bg-black/60 blur-[3px]"
            style={{ transformOrigin: "50% 50%" }}
          />
          <Image
            src="/logo/mark-motion-384.png"
            alt=""
            width={Math.round(figureHeight * (139 / 192))}
            height={figureHeight}
            className="admin-avatar-figure absolute bottom-[6%] left-1/2 -translate-x-1/2 select-none drop-shadow-[0_8px_18px_rgba(30,255,102,0.18)]"
            style={{ height: figureHeight, width: "auto" }}
            loading="eager"
          />
        </>
      )}
    </div>
  );
}
