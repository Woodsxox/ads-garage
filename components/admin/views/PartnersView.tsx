"use client";

import { type FormEvent, useDeferredValue, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { api, ApiError } from "@/lib/admin/api";
import { CATEGORY_NAMES, formatCount, formatDateTime, REGION_NAMES, ROUTE_NAMES, STATUS_NAMES } from "@/lib/admin/format";
import { useAdminQuery } from "@/lib/admin/hooks";
import type { Partner, PartnerStatus, PartnerSummary, PartnerUpdate } from "@/lib/admin/types";
import { SegmentedBar } from "../charts";
import { Card, ErrorPanel, Loading, PageTitle, Skeleton, Tag } from "../ui";

const STATUS_ORDER: PartnerStatus[] = ["not_started", "researching", "applied", "in_review", "approved", "live", "paused", "rejected", "on_hold"];
const STATUS_TONE: Record<PartnerStatus, "neutral" | "accent" | "sim" | "good" | "warn" | "bad"> = {
  not_started: "neutral",
  researching: "accent",
  applied: "accent",
  in_review: "sim",
  approved: "good",
  live: "good",
  paused: "warn",
  rejected: "bad",
  on_hold: "bad",
};
const ROUTE_HELP: Record<string, string> = {
  api: "Apply as a developer; users connect by logging in",
  partner: "A published reseller or partner program",
  exchange: "Reach their screens through an exchange or marketplace",
  sales: "Talk to their sales team and sign a contract",
  agency: "Needs a licensed local agency",
  blocked: "Don't onboard without legal advice",
};

const selectClass =
  "rounded-lg border border-white/12 bg-[#101010] px-3 py-2 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--accent)]/70";

export function PartnersView() {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [region, setRegion] = useState("");
  const [route, setRoute] = useState("");
  const [status, setStatus] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const deferredQ = useDeferredValue(q);

  const params = new URLSearchParams();
  if (deferredQ.trim()) params.set("q", deferredQ.trim());
  for (const [key, value] of Object.entries({ category, region, route, status })) if (value) params.set(key, value);
  const list = useAdminQuery<Partner[]>(`/admin/partners?${params.toString()}`);
  const summary = useAdminQuery<PartnerSummary>("/admin/partners/summary");
  const [edits, setEdits] = useState<Record<string, Partner>>({});

  const rows = useMemo(() => (list.data ?? []).map((p) => edits[p.id] ?? p), [list.data, edits]);

  if (list.error) return <ErrorPanel error={list.error} onRetry={list.reload} />;
  if (!list.data || !summary.data) return <Skeleton rows={4} />;
  const sm = summary.data;

  const onSaved = (partner: Partner) => {
    setEdits((current) => ({ ...current, [partner.id]: partner }));
    summary.reload();
  };

  return (
    <Loading loading={list.loading}>
      <PageTitle
        title="Ad partners"
        description="Every company Ads Garage could publish through: ad platforms, billboard marketplaces and owners, TV and cinema. Track where each partnership stands, who you're talking to and what happens next."
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Pipeline" subtitle={`${sm.total} companies · ${sm.verified} confirmed in research, the rest need confirming before you pitch.`}>
          <SegmentedBar
            format={formatCount}
            parts={STATUS_ORDER.filter((st) => sm.byStatus[st] > 0 || ["not_started", "live"].includes(st)).map((st) => ({
              name: STATUS_NAMES[st],
              value: sm.byStatus[st],
              color: PIPE_COLORS[st],
            }))}
          />
          <div className="mt-6 border-t border-white/[0.06] pt-5">
            <h3 className="text-[12.5px] text-[var(--ink-secondary)]">Start here</h3>
            <p className="mt-1 text-[12px] text-[var(--ink-muted)]">The order from the Partner Map: the most reach for the least negotiation. Select one to open it below.</p>
            <ol className="mt-3 grid gap-2 sm:grid-cols-2">
              {START_HERE.map((step, i) => (
                <li key={step.name}>
                  <button
                    type="button"
                    onClick={() => {
                      setQ(step.search);
                      setCategory("");
                      setRegion("");
                      setRoute("");
                      setStatus("");
                    }}
                    className="flex w-full items-start gap-3 rounded-lg border border-white/[0.06] px-3 py-2.5 text-left transition-colors hover:border-[var(--accent)]/40 hover:bg-white/[0.03]"
                  >
                    <span className="mt-0.5 font-mono text-[11px] text-[var(--accent)]">{String(i + 1).padStart(2, "0")}</span>
                    <span className="min-w-0">
                      <span className="block text-[13px] text-[var(--ink)]">{step.name}</span>
                      <span className="block text-[12px] text-[var(--ink-muted)]">{step.why}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </Card>
        <Card title="By category" subtitle="Live and in progress, out of all.">
          <ul className="flex flex-col gap-2.5">
            {sm.byCategory.map((c) => (
              <li key={c.category}>
                <button
                  type="button"
                  onClick={() => setCategory(category === c.category ? "" : c.category)}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-white/[0.04] ${category === c.category ? "bg-white/[0.06]" : ""}`}
                  aria-pressed={category === c.category}
                >
                  <span className="text-[var(--ink-secondary)]">{CATEGORY_NAMES[c.category]}</span>
                  <span className="font-mono text-[12px] tabular-nums text-[var(--ink-muted)]">
                    <span className="text-[var(--good-ink)]">{c.live}</span> · {c.inProgress} · {c.total}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2" role="search">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Search partners</span>
          <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, country or notes — try Lagos, New York, TV"
            className="w-full rounded-lg border border-white/12 bg-[#101010] py-2 pl-9 pr-3 text-[13px] text-[var(--ink)] outline-none placeholder:text-white/30 focus:border-[var(--accent)]/70"
          />
        </label>
        <Select label="Category" all="All categories" value={category} onChange={setCategory} options={CATEGORY_NAMES} />
        <Select label="Region" all="All regions" value={region} onChange={setRegion} options={REGION_NAMES} />
        <Select label="Route" all="All routes" value={route} onChange={setRoute} options={ROUTE_NAMES} />
        <Select label="Status" all="All statuses" value={status} onChange={setStatus} options={STATUS_NAMES} />
        {(q || category || region || route || status) && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              setCategory("");
              setRegion("");
              setRoute("");
              setStatus("");
            }}
            className="rounded-lg px-3 py-2 text-[12.5px] text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            Clear
          </button>
        )}
      </div>
      <p className="mt-3 font-mono text-[11px] text-[var(--ink-muted)]" aria-live="polite">
        {rows.length} of {sm.total} companies
      </p>

      <div className="mt-3 overflow-hidden rounded-xl border border-white/[0.07] bg-[var(--surface)]">
        {rows.length === 0 ? (
          <p className="p-6 text-[13px] text-[var(--ink-muted)]">No companies match. Clear a filter or try another word.</p>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {rows.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(openId === p.id ? null : p.id)}
                  aria-expanded={openId === p.id}
                  className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 text-left transition-colors hover:bg-white/[0.025] md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_120px_24px]"
                >
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-[13.5px] font-medium text-[var(--ink)]">{p.name}</span>
                      {!p.verified ? <span className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">confirm</span> : null}
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] text-[var(--ink-muted)]">{p.nextStep ? `Next: ${p.nextStep}` : p.note}</span>
                  </span>
                  <span className="hidden truncate text-[12.5px] text-[var(--ink-secondary)] md:block">{p.countries.join(", ")}</span>
                  <span className="hidden text-[12.5px] text-[var(--ink-secondary)] md:block">
                    {CATEGORY_NAMES[p.category]}
                    <span className="block text-[11.5px] text-[var(--ink-muted)]">{ROUTE_NAMES[p.route]}</span>
                  </span>
                  <span>
                    <Tag tone={STATUS_TONE[p.status]}>{STATUS_NAMES[p.status]}</Tag>
                  </span>
                  <Icon name={openId === p.id ? "chevronUp" : "chevronDown"} size={15} className="hidden text-[var(--ink-muted)] md:block" />
                </button>
                {openId === p.id && <PartnerEditor partner={p} onSaved={onSaved} />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Loading>
  );
}

/** The onboarding order recommended in the Partner Map research. */
const START_HERE = [
  { name: "Google Ads", search: "google ads", why: "Pro publishing. Brand verification, then Basic API access." },
  { name: "Meta", search: "meta (facebook", why: "Pro publishing to Facebook and Instagram. App review." },
  { name: "Blip", search: "blip", why: "US billboards. Has a reseller program for agencies." },
  { name: "AdQuick", search: "adquick", why: "US screens, including Times Square inventory." },
  { name: "Roku Ads Manager", search: "roku", why: "Streaming TV with a free self-serve API." },
  { name: "Alliance Media", search: "alliance media", why: "One deal across many African markets." },
] as const;

const PIPE_COLORS: Record<PartnerStatus, string> = {
  not_started: "var(--status-idle)",
  researching: "var(--series-1)",
  applied: "var(--series-2)",
  in_review: "var(--series-4)",
  approved: "var(--series-3)",
  live: "var(--status-good)",
  paused: "var(--status-serious)",
  rejected: "var(--status-critical)",
  on_hold: "var(--series-5)",
};

function Select({
  label,
  all,
  value,
  onChange,
  options,
}: {
  label: string;
  all: string;
  value: string;
  onChange: (v: string) => void;
  options: Record<string, string>;
}) {
  return (
    <label>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
        <option value="">{all}</option>
        {Object.entries(options).map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function PartnerEditor({ partner, onSaved }: { partner: Partner; onSaved: (p: Partner) => void }) {
  const [form, setForm] = useState({
    status: partner.status,
    accessLevel: partner.accessLevel ?? "",
    contactName: partner.contactName ?? "",
    contactEmail: partner.contactEmail ?? "",
    nextStep: partner.nextStep ?? "",
    adminNotes: partner.adminNotes ?? "",
  });
  const [state, setState] = useState<{ busy: boolean; message: string | null; error: boolean }>({ busy: false, message: null, error: false });
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const id = (key: string) => `partner-${partner.id}-${key}`;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setState({ busy: true, message: null, error: false });
    try {
      const body: PartnerUpdate = { ...form };
      const saved = await api<Partner>(`/admin/partners/${partner.id}`, { method: "PATCH", body });
      onSaved(saved);
      setState({ busy: false, message: "Saved", error: false });
    } catch (error) {
      setState({ busy: false, message: error instanceof ApiError ? error.message : "Couldn't save", error: true });
    }
  };

  const input =
    "mt-1.5 w-full rounded-lg border border-white/12 bg-[#101010] px-3 py-2 text-[13px] text-[var(--ink)] outline-none placeholder:text-white/25 focus:border-[var(--accent)]/70";

  return (
    <form onSubmit={save} className="grid gap-5 border-t border-white/[0.05] bg-black/20 px-4 py-5 lg:grid-cols-[1fr_1.4fr]">
      <div className="text-[13px] leading-6">
        <p className="text-[var(--ink-secondary)]">{partner.note}</p>
        <dl className="mt-4 grid grid-cols-[110px_1fr] gap-y-1.5 text-[12.5px]">
          <dt className="text-[var(--ink-muted)]">Countries</dt>
          <dd className="text-[var(--ink-secondary)]">{partner.countries.join(", ")}</dd>
          <dt className="text-[var(--ink-muted)]">Region</dt>
          <dd className="text-[var(--ink-secondary)]">{REGION_NAMES[partner.region]}</dd>
          <dt className="text-[var(--ink-muted)]">How to reach</dt>
          <dd className="text-[var(--ink-secondary)]">
            {ROUTE_NAMES[partner.route]} — {ROUTE_HELP[partner.route]}
          </dd>
          <dt className="text-[var(--ink-muted)]">Research</dt>
          <dd className="text-[var(--ink-secondary)]">{partner.verified ? "Confirmed in the November 2026 research" : "From general knowledge — confirm before pitching"}</dd>
          {partner.statusChangedAt ? (
            <>
              <dt className="text-[var(--ink-muted)]">Status changed</dt>
              <dd className="text-[var(--ink-secondary)]">{formatDateTime(partner.statusChangedAt)}</dd>
            </>
          ) : null}
        </dl>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-[12px] text-[var(--ink-secondary)]" htmlFor={id("status")}>
          Status
          <select id={id("status")} value={form.status} onChange={set("status")} className={`${input} pr-8`}>
            {STATUS_ORDER.map((st) => (
              <option key={st} value={st}>
                {STATUS_NAMES[st]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[12px] text-[var(--ink-secondary)]" htmlFor={id("access")}>
          Access granted
          <input id={id("access")} value={form.accessLevel} onChange={set("accessLevel")} maxLength={80} placeholder="e.g. Google Ads API Basic" className={input} />
        </label>
        <label className="text-[12px] text-[var(--ink-secondary)]" htmlFor={id("contact")}>
          Contact name
          <input id={id("contact")} value={form.contactName} onChange={set("contactName")} maxLength={120} className={input} />
        </label>
        <label className="text-[12px] text-[var(--ink-secondary)]" htmlFor={id("email")}>
          Contact email
          <input id={id("email")} type="email" value={form.contactEmail} onChange={set("contactEmail")} maxLength={254} className={input} />
        </label>
        <label className="text-[12px] text-[var(--ink-secondary)] sm:col-span-2" htmlFor={id("next")}>
          Next step
          <input id={id("next")} value={form.nextStep} onChange={set("nextStep")} maxLength={300} placeholder="e.g. Finish brand verification, then apply for Basic access" className={input} />
        </label>
        <label className="text-[12px] text-[var(--ink-secondary)] sm:col-span-2" htmlFor={id("notes")}>
          Notes
          <textarea id={id("notes")} value={form.adminNotes} onChange={set("adminNotes")} maxLength={1000} rows={3} className={input} />
        </label>
        <div className="flex items-center gap-3 sm:col-span-2">
          <button
            type="submit"
            disabled={state.busy}
            className="rounded-full bg-[var(--ink)] px-4 py-2 font-display text-[13px] font-semibold text-[var(--canvas)] hover:bg-[var(--accent)] disabled:opacity-50"
          >
            {state.busy ? "Saving…" : "Save"}
          </button>
          {state.message ? (
            <span role="status" className={`text-[12.5px] ${state.error ? "text-[#ff8b8b]" : "text-[var(--good-ink)]"}`}>
              {state.message}
            </span>
          ) : null}
        </div>
      </div>
    </form>
  );
}
