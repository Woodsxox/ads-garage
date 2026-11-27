"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ApiError, API_URL, restoreSession, sessionStore, signIn, signOut } from "@/lib/admin/api";
import { RANGE_PRESETS, RangeContext, useAdminQuery } from "@/lib/admin/hooks";
import type { SystemReport } from "@/lib/admin/types";
import { SumoAvatar } from "./SumoAvatar";
import { Tag } from "./ui";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/admin", label: "Overview", icon: "grid" },
  { href: "/admin/revenue", label: "Revenue", icon: "coin" },
  { href: "/admin/website-ads", label: "Website ads", icon: "eye" },
  { href: "/admin/campaigns", label: "Campaigns", icon: "megaphone" },
  { href: "/admin/partners", label: "Ad partners", icon: "globe" },
  { href: "/admin/users", label: "Users", icon: "users" },
  { href: "/admin/events", label: "Ad events", icon: "activity" },
  { href: "/admin/system", label: "System", icon: "server" },
];

const RANGE_KEY = "ag-admin-range";

/** Signs the admin in, then frames every admin page: navigation, date range and data notices. */
export function AdminShell({ children }: { children: ReactNode }) {
  const auth = useSyncExternalStore(sessionStore.subscribe, sessionStore.get, sessionStore.getServer);

  useEffect(() => {
    void restoreSession();
  }, []);

  if (auth.status === "loading") {
    return (
      <div className="grid min-h-svh place-items-center">
        <div className="flex flex-col items-center gap-4">
          <SumoAvatar size={120} />
          <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">Opening the garage…</p>
        </div>
      </div>
    );
  }
  if (auth.status === "signed-out") return <SignIn notice={auth.notice} />;
  if (auth.user?.role !== "admin") return <NoAccess email={auth.user?.email ?? ""} />;
  return <SignedIn email={auth.user.email} name={auth.user.displayName}>{children}</SignedIn>;
}

/** Signed in, but not as an admin: the website session is shared, so explain and offer a way out. */
function NoAccess({ email }: { email: string }) {
  return (
    <div className="grid min-h-svh place-items-center p-6">
      <div className="flex max-w-md flex-col items-center text-center">
        <SumoAvatar size={110} />
        <h1 className="mt-4 font-display text-[24px] font-semibold text-[var(--ink)]">This account isn&rsquo;t an admin</h1>
        <p className="mt-2 text-[13.5px] leading-6 text-[var(--ink-muted)]">
          You&rsquo;re signed in as <span className="text-[var(--ink-secondary)]">{email}</span>. Admin access is granted on the server with{" "}
          <code className="font-mono text-[12px]">npm run admin:grant</code>, then sign in again.
        </p>
        <div className="mt-6 flex gap-3">
          <Link href="/" className="rounded-full border border-white/15 px-4 py-2 text-[13px] hover:bg-white/5">
            Back to the site
          </Link>
          <button type="button" onClick={() => void signOut()} className="rounded-full bg-[var(--ink)] px-4 py-2 font-display text-[13px] font-semibold text-[var(--canvas)] hover:bg-[var(--accent)]">
            Sign in as someone else
          </button>
        </div>
      </div>
    </div>
  );
}

function SignedIn({ children, email, name }: { children: ReactNode; email: string; name: string | null }) {
  const pathname = usePathname();
  const [days, setDaysState] = useState(30);
  const [menuOpen, setMenuOpen] = useState(false);
  const system = useAdminQuery<SystemReport>("/admin/system");

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(RANGE_KEY));
      // Restoring a remembered preference after mount, so the server render and first paint agree.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (RANGE_PRESETS.some((p) => p.days === saved)) setDaysState(saved);
    } catch {
      // No storage: keep the default.
    }
  }, []);
  // Close the mobile menu whenever the page changes.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMenuOpen(false), [pathname]);

  const setDays = (value: number) => {
    setDaysState(value);
    try {
      localStorage.setItem(RANGE_KEY, String(value));
    } catch {
      // Not remembered, still applied.
    }
  };

  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`));
  const current = NAV.find((item) => isActive(item.href));

  const nav = (
    <nav aria-label="Admin" className="flex flex-col gap-0.5">
      {NAV.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(item.href) ? "page" : undefined}
          className={`group flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] transition-colors ${
            isActive(item.href) ? "bg-white/[0.07] text-[var(--ink)]" : "text-[var(--ink-secondary)] hover:bg-white/[0.04] hover:text-[var(--ink)]"
          }`}
        >
          <Icon name={item.icon} size={16} className={isActive(item.href) ? "text-[var(--accent)]" : "text-[var(--ink-muted)] group-hover:text-[var(--ink-secondary)]"} />
          {item.label}
        </Link>
      ))}
    </nav>
  );

  const profile = (
    <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
      <SumoAvatar size={44} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] text-[var(--ink)]">{name ?? "Admin"}</div>
        <div className="truncate text-[11.5px] text-[var(--ink-muted)]">{email}</div>
      </div>
      <button type="button" onClick={() => void signOut()} className="rounded-lg p-2 text-[var(--ink-muted)] hover:bg-white/5 hover:text-[var(--ink)]" aria-label="Sign out">
        <Icon name="logout" size={16} />
      </button>
    </div>
  );

  const report = system.data;
  return (
    <RangeContext.Provider value={{ days, setDays }}>
      <div className="flex min-h-svh">
        <aside className="sticky top-0 hidden h-svh w-[248px] shrink-0 flex-col justify-between border-r border-white/[0.07] bg-[#0e0e0e] p-4 lg:flex">
          <div>
            <Brand />
            <div className="mt-7">{nav}</div>
          </div>
          {profile}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[var(--canvas)]/85 backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="rounded-lg border border-white/10 p-2 lg:hidden"
                  aria-expanded={menuOpen}
                  aria-controls="admin-mobile-nav"
                  onClick={() => setMenuOpen((open) => !open)}
                  aria-label="Menu"
                >
                  <Icon name={menuOpen ? "x" : "menu"} size={16} />
                </button>
                <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                  Admin <span className="text-white/25">/</span> <span className="text-[var(--ink-secondary)]">{current?.label ?? "Overview"}</span>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex rounded-full border border-white/10 bg-white/[0.02] p-0.5" role="group" aria-label="Date range">
                  {RANGE_PRESETS.map((preset) => (
                    <button
                      key={preset.days}
                      type="button"
                      aria-pressed={days === preset.days}
                      onClick={() => setDays(preset.days)}
                      className={`rounded-full px-3 py-1 text-[12px] transition-colors ${
                        days === preset.days ? "bg-[var(--ink)] font-medium text-[var(--canvas)]" : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <Link href="/" className="hidden items-center gap-1.5 text-[12px] text-[var(--ink-muted)] hover:text-[var(--ink)] sm:inline-flex">
                  View site <Icon name="external" size={12} />
                </Link>
              </div>
            </div>
            {menuOpen && (
              <div id="admin-mobile-nav" className="border-t border-white/[0.07] px-4 py-3 lg:hidden">
                {nav}
                <div className="mt-3">{profile}</div>
              </div>
            )}
          </header>

          {report && (report.sampleData || report.platformConnector.simulated || report.websiteAds.simulated) && (
            <div className="border-b border-[var(--status-warning)]/20 bg-[var(--status-warning)]/[0.06] px-4 py-2.5 text-[12.5px] text-[var(--ink-secondary)] sm:px-6">
              <span className="inline-flex flex-wrap items-center gap-2">
                <Icon name="info" size={14} className="text-[var(--status-warning)]" />
                {report.sampleData ? <Tag tone="sim">Sample data</Tag> : null}
                {report.platformConnector.simulated || report.websiteAds.simulated ? <Tag tone="sim">Simulated connections</Tag> : null}
                <span>
                  {report.sampleData ? "Some numbers come from local sample data. " : ""}
                  Ad platforms and AdSense aren&rsquo;t connected yet, so their numbers are simulated and labelled.
                </span>
              </span>
            </div>
          )}

          <main id="main" className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-7 sm:px-6 lg:py-9">
            {children}
          </main>
        </div>
      </div>
    </RangeContext.Provider>
  );
}

function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-2.5 px-1">
      <span className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-white/[0.03]">
        {/* eslint-disable-next-line @next/next/no-img-element -- a tiny decorative mark */}
        <img src="/logo/mark-motion-96.png" alt="" width={18} height={24} className="h-6 w-auto" />
      </span>
      <span className="leading-tight">
        <span className="block font-display text-[15px] font-semibold text-[var(--ink)]">Ads Garage</span>
        <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--accent)]">Control room</span>
      </span>
    </Link>
  );
}

function SignIn({ notice }: { notice: string | null }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.code === "INVALID_CREDENTIALS"
            ? "That email and password don't match."
            : caught.status === 429
              ? "Too many attempts. Wait a minute and try again."
              : caught.message
          : "Something went wrong. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden border-r border-white/[0.07] bg-[radial-gradient(ellipse_at_30%_20%,rgba(30,255,102,0.09),transparent_55%),#0e0e0e] p-10 lg:flex lg:flex-col lg:justify-between">
        <Brand />
        <div className="flex items-end gap-8">
          <SumoAvatar size={220} />
          <div className="max-w-sm pb-6">
            <p className="font-display text-[34px] font-semibold leading-[1.05] text-[var(--ink)]">Every ad, every partner, one control room.</p>
            <p className="mt-4 text-[14px] leading-6 text-[var(--ink-muted)]">
              Revenue, website ad earnings, campaign results and partner onboarding, read straight from the Ads Garage API.
            </p>
          </div>
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">Admins only · access granted on the server</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm" noValidate>
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <SumoAvatar size={64} />
            <Brand />
          </div>
          <h1 className="font-display text-[26px] font-semibold text-[var(--ink)]">Sign in to admin</h1>
          <p className="mt-1.5 text-[13.5px] text-[var(--ink-muted)]">Use an Ads Garage account that has the admin role.</p>

          {notice ? <p className="mt-5 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-[13px] text-[var(--ink-secondary)]">{notice}</p> : null}

          <label className="mt-6 block text-[12.5px] text-[var(--ink-secondary)]" htmlFor="admin-email">
            Email
          </label>
          <input
            id="admin-email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2.5 text-[14px] text-[var(--ink)] outline-none transition-colors placeholder:text-white/25 focus:border-[var(--accent)]/70"
            placeholder="you@company.com"
          />
          <label className="mt-4 block text-[12.5px] text-[var(--ink-secondary)]" htmlFor="admin-password">
            Password
          </label>
          <input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2.5 text-[14px] text-[var(--ink)] outline-none transition-colors focus:border-[var(--accent)]/70"
          />

          {error ? (
            <p className="mt-4 flex items-start gap-2 text-[13px] text-[#ff8b8b]" role="alert">
              <Icon name="alert" size={15} className="mt-0.5 shrink-0" />
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={busy || !email || !password}
            className="mt-6 w-full rounded-full bg-[var(--ink)] px-5 py-2.5 font-display text-[14px] font-semibold text-[var(--canvas)] transition-colors hover:bg-[var(--accent)] disabled:opacity-40"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <p className="mt-6 text-[11.5px] leading-5 text-[var(--ink-muted)]">
            API: <span className="font-mono">{API_URL}</span>
          </p>
        </form>
      </div>
    </div>
  );
}
