"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { Campaign, ConnectedAccount } from "@/lib/domain/types";
import type { AdDesign } from "@/lib/studio/model";
import { api, ApiError, currentUser, restoreSession, type SessionState, sessionStore } from "./session";

/*
 * A small cache for the signed-in user's data, shared by every page. Each resource loads once per
 * user, mutations update it in place, and signing out clears it.
 */

export type PlanId = "starter" | "pro" | "ultra";

export interface PlanLimits {
  maxProjects: number;
  proFormats: boolean;
  aiCreditsPerMonth: number;
  publishing: boolean;
  maxConnectedAccounts: number;
}

export interface MyPlan {
  planId: PlanId;
  limits: PlanLimits;
  subscription: { status: string; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean } | null;
}

interface Entry<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  /** The user this data belongs to, so a different sign-in never sees it. */
  owner: string | null;
}

const EMPTY: Entry<never> = Object.freeze({ data: null, error: null, loading: false, owner: null });
const cache = new Map<string, Entry<unknown>>();
const subscribers = new Map<string, Set<() => void>>();

function emit(key: string): void {
  subscribers.get(key)?.forEach((listener) => listener());
}

function patch<T>(key: string, next: Partial<Entry<T>>): void {
  cache.set(key, { ...(cache.get(key) ?? EMPTY), ...next });
  emit(key);
}

async function load(key: string, path: string): Promise<void> {
  const owner = currentUser()?.id ?? null;
  if (!owner) return;
  patch(key, { loading: true, error: null });
  try {
    const data = await api<unknown>(path);
    if (currentUser()?.id === owner) patch(key, { data, error: null, loading: false, owner });
  } catch (error) {
    patch(key, { loading: false, error: error instanceof ApiError ? error : new ApiError(0, "UNKNOWN", "Something went wrong"), owner });
  }
}

/** Replaces cached data after a change, so every page shows it without a refetch. */
export function setCached<T>(key: string, update: (current: T | null) => T): void {
  const entry = (cache.get(key) ?? EMPTY) as Entry<T>;
  patch(key, { data: update(entry.data), owner: currentUser()?.id ?? null });
}

/** Marks data as out of date. Pages showing it reload it. */
export function invalidate(key: string): void {
  patch(key, { owner: null, error: null });
}

// Signing out (or switching user) empties the cache.
let lastUser: string | null = null;
sessionStore.subscribe(() => {
  const id = sessionStore.get().user?.id ?? null;
  if (id === lastUser) return;
  lastUser = id;
  for (const key of [...cache.keys()]) {
    cache.delete(key);
    emit(key);
  }
});

/** The session, restored on first use. */
export function useSession(): SessionState {
  const session = useSyncExternalStore(sessionStore.subscribe, sessionStore.get, sessionStore.getServer);
  useEffect(() => {
    void restoreSession();
  }, []);
  return session;
}

export interface Resource<T> {
  data: T | null;
  error: ApiError | null;
  /** True until the first answer arrives, including while the session is being restored. */
  loading: boolean;
  reload: () => void;
}

/** Loads `path` for the signed-in user. `path: null` (or signed out) loads nothing. */
export function useResource<T>(key: string, path: string | null): Resource<T> {
  const session = useSession();
  const subscribe = useCallback(
    (listener: () => void) => {
      const set = subscribers.get(key) ?? new Set();
      set.add(listener);
      subscribers.set(key, set);
      return () => set.delete(listener);
    },
    [key],
  );
  const entry = useSyncExternalStore(
    subscribe,
    () => (cache.get(key) ?? EMPTY) as Entry<T>,
    () => EMPTY as Entry<T>,
  );
  const user = session.user?.id ?? null;
  const stale = entry.owner !== user && !entry.loading;

  useEffect(() => {
    if (path && user && stale && !entry.error) void load(key, path);
  }, [key, path, user, stale, entry.error]);

  const reload = useCallback(() => {
    if (path) void load(key, path);
  }, [key, path]);

  const fresh = entry.owner === user;
  return {
    data: fresh ? entry.data : null,
    error: fresh ? entry.error : null,
    loading: session.status === "loading" || (Boolean(path) && Boolean(user) && !fresh && !entry.error),
    reload,
  };
}

/* ───────────── the user's data ───────────── */

export const KEYS = { plan: "plan", projects: "projects", accounts: "accounts", campaigns: "campaigns" } as const;

const STARTER_LIMITS: PlanLimits = { maxProjects: 10, proFormats: false, aiCreditsPerMonth: 50, publishing: false, maxConnectedAccounts: 0 };

/** The user's plan from the server. Signed-out visitors and loading states read as Starter. */
export function usePlan(): Resource<MyPlan> & { planId: PlanId; limits: PlanLimits; signedIn: boolean } {
  const session = useSession();
  const resource = useResource<MyPlan>(KEYS.plan, "/plans/me");
  return {
    ...resource,
    planId: resource.data?.planId ?? "starter",
    limits: resource.data?.limits ?? STARTER_LIMITS,
    signedIn: session.status === "signed-in",
  };
}

const RANK: Record<PlanId, number> = { starter: 0, pro: 1, ultra: 2 };
export const planAtLeast = (plan: PlanId, required: PlanId): boolean => RANK[plan] >= RANK[required];

/** Up to 200 of the user's designs, most recently edited first. */
export function useMyProjects(): Resource<AdDesign[]> {
  const resource = useResource<{ items: AdDesign[] }>(KEYS.projects, "/projects?limit=200");
  return { ...resource, data: resource.data?.items ?? null };
}

export function useMyAccounts(): Resource<ConnectedAccount[]> {
  return useResource<ConnectedAccount[]>(KEYS.accounts, "/integrations/accounts");
}

export function useMyCampaigns(): Resource<Campaign[]> {
  return useResource<Campaign[]>(KEYS.campaigns, "/integrations/campaigns");
}
