"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";

export const RANGE_PRESETS = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "12 months" },
] as const;

/** The date range every chart and number on the page follows. */
export const RangeContext = createContext<{ days: number; setDays: (days: number) => void }>({ days: 30, setDays: () => undefined });
export const useRange = () => useContext(RangeContext);

export interface Query<T> {
  data: T | null;
  error: ApiError | null;
  /** True during any request, including a reload that keeps the previous data on screen. */
  loading: boolean;
  reload: () => void;
}

/**
 * Fetches an admin endpoint and refetches when `path` changes. While it reloads, the previous data
 * stays on screen (the page dims it) instead of flashing empty.
 */
export function useAdminQuery<T>(path: string | null): Query<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const [nonce, setNonce] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    if (!path) return;
    const id = ++latest.current;
    // Starting a request is the point of this effect; the state change only marks it as in flight.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    api<T>(path)
      .then((result) => {
        if (id !== latest.current) return;
        setData(result);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (id !== latest.current) return;
        setError(caught instanceof ApiError ? caught : new ApiError(0, "UNKNOWN", "Something went wrong"));
      })
      .finally(() => {
        if (id === latest.current) setLoading(false);
      });
  }, [path, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data, error, loading, reload };
}
