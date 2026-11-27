"use client";

import { type RefObject, useEffect } from "react";

/**
 * Calls `onView` once, when at least half of the element has been on screen for a full second:
 * the common definition of a viewable display ad. Does nothing while `enabled` is false.
 */
export function useViewedOnce(ref: RefObject<HTMLElement | null>, enabled: boolean, onView: () => void): void {
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof IntersectionObserver === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
          timer ??= setTimeout(() => {
            observer.disconnect();
            onView();
          }, 1000);
        } else if (timer) {
          clearTimeout(timer);
          timer = undefined;
        }
      },
      { threshold: [0, 0.5, 1] },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
    };
    // onView is called at most once per mount; a new callback identity must not restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, enabled]);
}
