"use client";

import { useSyncExternalStore } from "react";

/*
 * General client hooks. Account data (plan, designs, connected accounts, campaigns) comes from the
 * API through `lib/account/data`.
 */

const noop = () => () => {};

/** false during server render and hydration, true afterwards. Use to gate browser-only data. */
export function useHydrated(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

/** A clock that ticks every `intervalMs`. Returns 0 on the server so markup stays stable. */
export function useNow(intervalMs: number): number {
  return useSyncExternalStore(
    (onChange) => {
      const id = setInterval(onChange, intervalMs);
      return () => clearInterval(id);
    },
    () => Math.floor(Date.now() / intervalMs) * intervalMs,
    () => 0,
  );
}
