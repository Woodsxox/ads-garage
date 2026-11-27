"use client";

import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { formatDay } from "@/lib/admin/format";

/*
 * Charts for the admin dashboard, drawn as plain SVG. They follow one set of rules: one y-axis,
 * 2px lines, hairline grids, a legend for two or more series, a crosshair tooltip that lists every
 * series, and a table view for every chart. Series colors are the validated categorical slots in
 * admin.css (--series-1 … --series-6), always assigned in that order.
 */

export const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5)", "var(--series-6)"] as const;

/** Width of an element, kept up to date. Charts draw to the width they are given. */
function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** Round axis maximum and ticks: 0, 250, 500… never an odd 0, 317, 634. */
function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? rough;
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}

export interface LineSeries {
  name: string;
  values: number[];
}

/**
 * A daily line chart. One series gets a soft area wash and an end label; two or more get a legend.
 * Hover or arrow keys move a crosshair that reads out every series for that day.
 */
export function LineChart({
  days,
  series,
  format,
  axisFormat = format,
  height = 220,
  label,
}: {
  days: string[];
  series: LineSeries[];
  /** Formats values in the tooltip and the end label. */
  format: (value: number) => string;
  /** Formats the y-axis ticks. Defaults to `format`. */
  axisFormat?: (value: number) => string;
  height?: number;
  label: string;
}) {
  const [wrap, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const gradient = useId();

  const pad = { top: 14, right: series.length === 1 ? 64 : 16, bottom: 26, left: 52 };
  const innerW = Math.max(0, width - pad.left - pad.right);
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(0, ...series.flatMap((s) => s.values));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const x = (i: number) => pad.left + (days.length <= 1 ? innerW / 2 : (i / (days.length - 1)) * innerW);
  const y = (v: number) => pad.top + innerH - (v / top) * innerH;

  const paths = useMemo(
    () => series.map((s) => s.values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- x and y are derived from the listed inputs.
    [series, innerW, innerH, top, days.length],
  );

  const pick = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / Math.max(1, box.width);
    setActive(Math.max(0, Math.min(days.length - 1, Math.round(ratio * (days.length - 1)))));
  };
  const keys = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === "ArrowRight") setActive((i) => Math.min(days.length - 1, (i ?? days.length - 1) + 1));
    else if (event.key === "ArrowLeft") setActive((i) => Math.max(0, (i ?? days.length - 1) - 1));
    else if (event.key === "Escape") setActive(null);
    else return;
    event.preventDefault();
  };

  const xLabels = days.length > 2 ? [0, Math.floor((days.length - 1) / 2), days.length - 1] : days.map((_, i) => i);
  const last = days.length - 1;

  return (
    <div ref={wrap} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`${label}. Use the left and right arrow keys to read each day.`}
          tabIndex={0}
          onKeyDown={keys}
          onBlur={() => setActive(null)}
          className="block outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
        >
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--series-1)" stopOpacity="0.16" />
              <stop offset="100%" stopColor="var(--series-1)" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} stroke="var(--grid)" strokeWidth={1} />
              <text x={pad.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-[var(--ink-muted)] font-mono text-[10px] tabular-nums">
                {axisFormat(tick)}
              </text>
            </g>
          ))}
          {xLabels.map((i) => (
            <text
              key={i}
              x={x(i)}
              y={height - 8}
              textAnchor={i === 0 ? "start" : i === last ? "end" : "middle"}
              className="fill-[var(--ink-muted)] font-mono text-[10px]"
            >
              {formatDay(days[i])}
            </text>
          ))}
          {series.length === 1 && days.length > 1 && (
            <path d={`${paths[0]}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`} fill={`url(#${gradient})`} />
          )}
          {paths.map((d, s) => (
            <path key={series[s].name} d={d} fill="none" stroke={SERIES[s]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {series.map((s, i) => (
            <circle key={s.name} cx={x(last)} cy={y(s.values[last] ?? 0)} r={4} fill={SERIES[i]} stroke="var(--surface)" strokeWidth={2} />
          ))}
          {series.length === 1 && (
            <text x={x(last) + 9} y={y(series[0].values[last] ?? 0)} dy="0.32em" className="fill-[var(--ink)] font-mono text-[11px] tabular-nums">
              {format(series[0].values[last] ?? 0)}
            </text>
          )}
          {active !== null && (
            <g pointerEvents="none">
              <line x1={x(active)} x2={x(active)} y1={pad.top} y2={pad.top + innerH} stroke="var(--ink-muted)" strokeWidth={1} />
              {series.map((s, i) => (
                <circle key={s.name} cx={x(active)} cy={y(s.values[active] ?? 0)} r={4} fill={SERIES[i]} stroke="var(--surface)" strokeWidth={2} />
              ))}
            </g>
          )}
          <rect
            x={pad.left}
            y={pad.top}
            width={innerW}
            height={innerH}
            fill="transparent"
            onPointerMove={pick}
            onPointerDown={pick}
            onPointerLeave={() => setActive(null)}
          />
        </svg>
      )}
      {active !== null && width > 0 && (
        <div
          className="pointer-events-none absolute top-1 z-10 min-w-[150px] rounded-md border border-white/10 bg-[#0f0f0f]/95 px-3 py-2 shadow-xl"
          style={x(active) > width * 0.6 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}
          role="status"
        >
          <div className="font-mono text-[10px] uppercase tracking-[0.04em] text-[var(--ink-muted)]">{formatDay(days[active])}</div>
          {series.map((s, i) => (
            <div key={s.name} className="mt-1.5 flex items-center gap-2">
              <span className="h-0.5 w-3 rounded-full" style={{ background: SERIES[i] }} aria-hidden="true" />
              <span className="font-display text-[15px] font-semibold tabular-nums text-[var(--ink)]">{format(s.values[active] ?? 0)}</span>
              <span className="text-[12px] text-[var(--ink-secondary)]">{s.name}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Legend for two or more series. Line keys for lines, square keys for bars and segments. */
export function Legend({ items, shape = "line" }: { items: { name: string; color: string }[]; shape?: "line" | "square" }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
      {items.map((item) => (
        <li key={item.name} className="flex items-center gap-2 text-[12px] text-[var(--ink-secondary)]">
          <span
            aria-hidden="true"
            className={shape === "line" ? "h-0.5 w-3.5 rounded-full" : "h-2.5 w-2.5 rounded-[3px]"}
            style={{ background: item.color }}
          />
          {item.name}
        </li>
      ))}
    </ul>
  );
}

/**
 * Horizontal bars for one measure across categories, biggest first. One color, because the bars
 * differ by length, not identity. The value sits at the tip; the label sits above the bar.
 */
export function BarList({
  items,
  format,
  empty = "Nothing in this range yet.",
}: {
  items: { label: ReactNode; key: string; value: number; note?: ReactNode }[];
  format: (value: number) => string;
  empty?: string;
}) {
  const max = Math.max(0, ...items.map((i) => i.value));
  if (items.length === 0 || max === 0) return <p className="py-6 text-[13px] text-[var(--ink-muted)]">{empty}</p>;
  return (
    <ul className="flex flex-col gap-3.5">
      {items.map((item) => (
        <li key={item.key} className="group">
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="min-w-0 truncate text-[var(--ink-secondary)] group-hover:text-[var(--ink)]">{item.label}</span>
            <span className="shrink-0 font-mono text-[12px] tabular-nums text-[var(--ink)]">
              {format(item.value)}
              {item.note ? <span className="ml-2 text-[var(--ink-muted)]">{item.note}</span> : null}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full rounded-full bg-white/[0.04]">
            <div
              className="h-2 rounded-full bg-[var(--series-1)] transition-[filter] group-hover:brightness-125"
              style={{ width: `${Math.max(1.5, (item.value / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** One whole split into parts, as a thin bar with a legend that names each part and its count. */
export function SegmentedBar({ parts, format }: { parts: { name: string; value: number; color: string }[]; format: (value: number) => string }) {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  const shown = parts.filter((p) => p.value > 0);
  return (
    <div>
      <div
        className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full bg-white/[0.04]"
        role="img"
        aria-label={parts.map((p) => `${p.name}: ${format(p.value)}`).join(", ")}
      >
        {shown.map((p) => (
          <div key={p.name} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(p.value / total) * 100}%`, background: p.color }} title={`${p.name}: ${format(p.value)}`} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
        {parts.map((p) => (
          <li key={p.name} className="flex items-center gap-2 text-[12px] text-[var(--ink-secondary)]">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} />
            <span className="min-w-0 truncate">{p.name}</span>
            <span className="ml-auto font-mono tabular-nums text-[var(--ink)]">{format(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A small trend line for a stat tile: the period in a quiet tone, today as a bright dot. */
export function Sparkline({ values, height = 32 }: { values: number[]; height?: number }) {
  const width = 120;
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (width - 6) + 3, height - 3 - (v / max) * (height - 6)] as const);
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="overflow-visible">
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--ink-muted)" strokeWidth={1.5} strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r={3} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
    </svg>
  );
}

/** A simple data table: the accessible twin of every chart, and the home of exact values. */
export function DataTable({
  columns,
  rows,
  caption,
}: {
  columns: { key: string; label: string; numeric?: boolean }[];
  rows: Record<string, ReactNode>[];
  caption?: string;
}) {
  return (
    <div className="max-h-[420px] overflow-auto">
      <table className="w-full border-collapse text-[13px]">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead className="sticky top-0 bg-[var(--surface)]">
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={`border-b border-white/10 px-3 py-2 font-mono text-[10px] font-normal uppercase tracking-[0.04em] text-[var(--ink-muted)] ${c.numeric ? "text-right" : "text-left"}`}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="hover:bg-white/[0.03]">
              {columns.map((c) => (
                <td key={c.key} className={`border-b border-white/[0.06] px-3 py-2 ${c.numeric ? "text-right font-mono tabular-nums" : ""}`}>
                  {row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
