/**
 * The signed-in session, shared by the whole web app (website and admin dashboard).
 *
 * The access token lives in memory only. The refresh token is kept in localStorage so a session
 * survives reloads and new tabs. Refresh tokens are single-use, and presenting one twice signs the
 * user out everywhere, so refreshes are serialised across tabs with the Web Locks API and always
 * use the newest token in storage.
 */

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1").replace(/\/+$/, "");

const REFRESH_KEY = "ag-session-refresh";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export interface SessionUser {
  id: string;
  email: string;
  displayName: string | null;
  role: "user" | "admin";
}

export type SessionState = { status: "loading" | "signed-out" | "signed-in"; user: SessionUser | null; notice: string | null };

let accessToken: string | null = null;
let state: SessionState = { status: "loading", user: null, notice: null };
const listeners = new Set<() => void>();
const SERVER_STATE: SessionState = Object.freeze({ status: "loading", user: null, notice: null });

function setState(next: Partial<SessionState>): void {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

/** For `useSyncExternalStore`. Snapshots keep their identity until something changes. */
export const sessionStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: (): SessionState => state,
  getServer: (): SessionState => SERVER_STATE,
};

export const currentUser = (): SessionUser | null => state.user;

function readRefresh(): string | null {
  try {
    return localStorage.getItem(REFRESH_KEY);
  } catch {
    return null;
  }
}

function writeRefresh(token: string | null): void {
  try {
    if (token) localStorage.setItem(REFRESH_KEY, token);
    else localStorage.removeItem(REFRESH_KEY);
  } catch {
    // Storage blocked: the session still works until this tab reloads.
  }
}

async function readError(response: Response): Promise<ApiError> {
  let body: { message?: string | string[]; code?: string; details?: unknown } = {};
  try {
    body = await response.json();
  } catch {
    // Not JSON: fall back to the status text.
  }
  const message = Array.isArray(body.message) ? body.message.join(". ") : (body.message ?? response.statusText);
  return new ApiError(response.status, body.code ?? `HTTP_${response.status}`, message || "Request failed", body.details);
}

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(`${API_URL}${path}`, { ...init, headers: { "content-type": "application/json", ...init.headers } });
  } catch {
    throw new ApiError(0, "API_UNREACHABLE", "Can't reach the Ads Garage server. Check your connection, or that ads-backend is running.");
  }
}

type Tokens = { accessToken: string; refreshToken: string; user: SessionUser };

function accept(tokens: Tokens): void {
  accessToken = tokens.accessToken;
  writeRefresh(tokens.refreshToken);
  setState({ status: "signed-in", user: tokens.user, notice: null });
}

function signOutLocally(notice: string | null = null): void {
  accessToken = null;
  writeRefresh(null);
  setState({ status: "signed-out", user: null, notice });
}

/** Runs `task` while holding a lock shared by every tab, where the browser supports it. */
async function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  return locks ? locks.request("ag-session-refresh", task) : task();
}

let refreshing: Promise<boolean> | null = null;

/** Swaps the newest stored refresh token for a fresh pair. Concurrent callers in this tab share one request. */
function refresh(): Promise<boolean> {
  refreshing ??= withRefreshLock(async () => {
    // Two attempts: without lock support, another tab can rotate the token mid-request.
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = readRefresh();
      if (!token) {
        signOutLocally();
        return false;
      }
      const response = await call("/auth/refresh", { method: "POST", body: JSON.stringify({ refreshToken: token }) });
      if (response.ok) {
        accept(await response.json());
        return true;
      }
      const newer = readRefresh();
      if (newer && newer !== token) continue;
      if (response.status !== 401) {
        // Rate limited or a server problem: the token is still good, so keep it for the next try.
        accessToken = null;
        setState({ status: "signed-out", user: null, notice: "We couldn't reach your account just now. Reload the page in a moment." });
        return false;
      }
      signOutLocally("Your session ended. Please sign in again.");
      return false;
    }
    return false;
  })
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.code === "API_UNREACHABLE") setState({ status: "signed-out", notice: error.message });
      return false;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

let restored = false;

/** Restores the session after a reload. Safe to call from many components; it runs once. */
export async function restoreSession(): Promise<void> {
  if (restored) return;
  restored = true;
  if (typeof window !== "undefined") {
    // Signing out in one tab signs out the others.
    window.addEventListener("storage", (event) => {
      if (event.key === REFRESH_KEY && event.newValue === null && state.status === "signed-in") signOutLocally();
    });
  }
  if (!readRefresh()) return setState({ status: "signed-out" });
  await refresh();
}

export async function signIn(email: string, password: string): Promise<SessionUser> {
  const response = await call("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
  if (!response.ok) throw await readError(response);
  const tokens: Tokens = await response.json();
  accept(tokens);
  return tokens.user;
}

export async function signUp(email: string, password: string, displayName?: string): Promise<SessionUser> {
  const response = await call("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, ...(displayName ? { displayName } : {}) }),
  });
  if (!response.ok) throw await readError(response);
  const tokens: Tokens = await response.json();
  accept(tokens);
  return tokens.user;
}

export async function signOut(): Promise<void> {
  const token = readRefresh();
  const access = accessToken;
  signOutLocally();
  if (token && access) {
    await call("/auth/logout", {
      method: "POST",
      headers: { authorization: `Bearer ${access}` },
      body: JSON.stringify({ refreshToken: token }),
    }).catch(() => undefined);
  }
}

/** Updates the signed-in user's details after a profile change. */
export function updateSessionUser(user: SessionUser): void {
  if (state.status === "signed-in") setState({ user });
}

/**
 * An authenticated request. Refreshes once on an expired access token, then signs out. Resolves to
 * `undefined` for responses without a body (204).
 */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (state.status !== "signed-in" || !accessToken) throw new ApiError(401, "SIGNED_OUT", "Sign in to continue.");
  const send = () =>
    call(path, {
      method: init.method ?? "GET",
      headers: accessToken ? { authorization: `Bearer ${accessToken}` } : {},
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });

  let response = await send();
  if (response.status === 401 && (await refresh())) response = await send();
  if (response.status === 401) signOutLocally("Your session ended. Please sign in again.");
  if (!response.ok) throw await readError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** A request that needs no account, such as the plan catalog or first-party analytics. */
export async function publicApi<T>(path: string, init: { method?: string; body?: unknown; keepalive?: boolean } = {}): Promise<T> {
  const response = await call(path, {
    method: init.method ?? "GET",
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    keepalive: init.keepalive,
  });
  if (!response.ok) throw await readError(response);
  if (response.status === 204 || response.status === 202) return (await response.json().catch(() => undefined)) as T;
  return (await response.json()) as T;
}
