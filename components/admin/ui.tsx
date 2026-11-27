"use client";

import { type ReactNode, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import type { ApiError } from "@/lib/admin/api";
import type { Trend } from "@/lib/admin/types";
import { Sparkline } from "./charts";

/** A panel. `table` adds a Chart / Table switch, so every chart's exact values are one click away. */
export function Card({
  title,
  subtitle,
  tags,
  actions,
  table,
  children,
  className = "",
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  tags?: ReactNode;
  actions?: ReactNode;
  table?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <section className={`flex min-w-0 flex-col rounded-xl border border-white/[0.07] bg-[var(--surface)] p-5 ${className}`}>
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-[15px] font-semibold text-[var(--ink)]">{title}</h2>
            {tags}
          </div>
          {subtitle ? <p className="mt-1 text-[12.5px] leading-5 text-[var(--ink-muted)]">{subtitle}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          {table ? (
            <div className="flex rounded-full border border-white/10 p-0.5 text-[11px]" role="group" aria-label="View">
              {(["chart", "table"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={`rounded-full px-2.5 py-1 capitalize transition-colors ${view === v ? "bg-white/10 text-[var(--ink)]" : "text-[var(--ink-muted)] hover:text-[var(--ink)]"}`}
                >
                  {v}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </header>
      <div className="min-w-0 flex-1">{view === "table" && table ? table : children}</div>
    </section>
  );
}

/** A small label for state. Simulated and sample data are always tagged, never hidden. */
export function Tag({ tone = "neutral", children }: { tone?: "neutral" | "sim" | "good" | "warn" | "bad" | "accent"; children: ReactNode }) {
  const tones = {
    neutral: "border-white/15 text-[var(--ink-secondary)]",
    sim: "border-[var(--status-warning)]/50 text-[var(--status-warning)]",
    good: "border-[var(--status-good)]/60 text-[var(--status-good)]",
    warn: "border-[var(--status-serious)]/60 text-[var(--status-serious)]",
    bad: "border-[var(--status-critical)]/70 text-[#ff8b8b]",
    accent: "border-[var(--accent)]/50 text-[var(--accent)]",
  } as const;
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.04em] ${tones[tone]}`}>{children}</span>;
}

export const SimulatedTag = () => <Tag tone="sim">Simulated</Tag>;

/** Change against the previous period. Arrow and sign carry direction, so color is never the only cue. */
export function Delta({ trend, label = "vs previous period" }: { trend: Trend; label?: string }) {
  if (trend.changePct === null) return <span className="text-[12px] text-[var(--ink-muted)]">New {label.replace("vs", "since")}</span>;
  const up = trend.changePct > 0;
  const flat = trend.changePct === 0;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] text-[var(--ink-muted)]">
      <span className={`inline-flex items-center gap-0.5 font-mono tabular-nums ${flat ? "text-[var(--ink-secondary)]" : up ? "text-[var(--good-ink)]" : "text-[#ff8b8b]"}`}>
        {flat ? "±" : <Icon name={up ? "chevronUp" : "chevronDown"} size={12} />}
        {Math.abs(trend.changePct)}%
      </span>
      {label}
    </span>
  );
}

/** Label, value, change, and an optional trend line. */
export function StatTile({
  label,
  value,
  trend,
  spark,
  tags,
  hint,
}: {
  label: string;
  value: string;
  trend?: Trend;
  spark?: number[];
  tags?: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-white/[0.07] bg-[var(--surface)] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[12.5px] text-[var(--ink-secondary)]">{label}</span>
        {tags}
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 font-display text-[26px] font-semibold leading-none text-[var(--ink)]">{value}</div>
        {spark ? <Sparkline values={spark} /> : null}
      </div>
      <div className="min-h-[18px]">{trend ? <Delta trend={trend} /> : hint ? <span className="text-[12px] text-[var(--ink-muted)]">{hint}</span> : null}</div>
    </div>
  );
}

export function PageTitle({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-[clamp(1.6rem,2.6vw,2.2rem)] font-semibold leading-tight text-[var(--ink)]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-[70ch] text-[13.5px] leading-6 text-[var(--ink-muted)]">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function ErrorPanel({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--status-critical)]/40 bg-[var(--status-critical)]/[0.07] p-4 text-[13px]">
      <div className="flex items-center gap-2.5 text-[var(--ink)]">
        <Icon name="alert" size={16} className="text-[#ff8b8b]" />
        <span>{error.message}</span>
      </div>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="rounded-full border border-white/15 px-3 py-1 text-[12px] hover:bg-white/5">
          Try again
        </button>
      ) : null}
    </div>
  );
}

/** Wraps page content so a reload dims the previous numbers instead of flashing empty. */
export function Loading({ loading, children }: { loading: boolean; children: ReactNode }) {
  return <div className={`transition-opacity duration-200 ${loading ? "opacity-55" : "opacity-100"}`} aria-busy={loading}>{children}</div>;
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-28 animate-pulse rounded-xl border border-white/[0.05] bg-white/[0.02]" />
      ))}
    </div>
  );
}

/** A button for slow actions, with its own busy state and result line. */
export function ActionButton({
  onClick,
  children,
  icon = "refresh",
}: {
  onClick: () => Promise<string>;
  children: ReactNode;
  icon?: "refresh" | "download";
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3">
      {result ? <span className="text-[12px] text-[var(--ink-muted)]" role="status">{result}</span> : null}
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setResult(null);
          try {
            setResult(await onClick());
          } catch (error) {
            setResult(error instanceof Error ? error.message : "Something went wrong");
          } finally {
            setBusy(false);
          }
        }}
        className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-1.5 text-[12.5px] text-[var(--ink)] transition-colors hover:border-[var(--accent)]/60 hover:bg-white/5 disabled:opacity-50"
      >
        <Icon name={icon} size={14} className={busy ? "animate-spin" : ""} />
        {busy ? "Working…" : children}
      </button>
    </div>
  );
}
