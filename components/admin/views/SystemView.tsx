"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { API_URL } from "@/lib/admin/api";
import { formatCount, formatDateTime, humanize } from "@/lib/admin/format";
import { useAdminQuery } from "@/lib/admin/hooks";
import type { SystemReport } from "@/lib/admin/types";
import { Card, ErrorPanel, Loading, PageTitle, Skeleton, Tag } from "../ui";

export function SystemView() {
  const query = useAdminQuery<SystemReport>("/admin/system");
  const r = query.data;
  if (query.error) return <ErrorPanel error={query.error} onRetry={query.reload} />;
  if (!r) return <Skeleton rows={2} />;

  return (
    <Loading loading={query.loading}>
      <PageTitle title="System" description="What the API is connected to, what is still simulated, and how much data it holds." />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Connections">
          <ul className="divide-y divide-white/[0.06]">
            <Row label="API" detail={<span className="font-mono text-[12px]">{API_URL}</span>} state={<Tag tone="good">Reachable</Tag>} />
            <Row label="Environment" detail={`${humanize(r.environment)} · database ${r.database === "sqlite" ? "SQLite (local)" : "PostgreSQL"}`} state={<Tag tone={r.environment === "production" ? "good" : "neutral"}>{r.environment}</Tag>} />
            <Row
              label="Payments (Stripe)"
              detail={r.billing.configured ? "Checkout, billing portal and webhooks are on." : "Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET, and send invoice.paid and charge.refunded to the webhook."}
              state={r.billing.configured ? <Tag tone="good">Configured</Tag> : <Tag tone="warn">Not configured</Tag>}
            />
            <Row
              label="Ad platforms"
              detail={r.platformConnector.simulated ? "Google Ads, YouTube, TikTok and Meta run on the simulator until each API approves Ads Garage." : "Real platform connectors are active."}
              state={r.platformConnector.simulated ? <Tag tone="sim">Simulated</Tag> : <Tag tone="good">Live</Tag>}
            />
            <Row
              label="Website ads (AdSense)"
              detail={r.websiteAds.note}
              state={r.websiteAds.simulated ? <Tag tone="sim">Simulated</Tag> : r.websiteAds.connected ? <Tag tone="good">Connected</Tag> : <Tag tone="warn">Not connected</Tag>}
            />
            <Row label="AI provider" detail="Copy generation is metered by plan credits." state={<Tag tone={r.ai.provider === "mock" ? "sim" : "good"}>{r.ai.provider === "mock" ? "Mock" : r.ai.provider}</Tag>} />
            <Row
              label="Simulation"
              detail={r.simulationAllowed ? "Simulated results may be imported. Turn off with ANALYTICS_SIMULATE=false." : "Off: only real connections import data."}
              state={<Tag tone={r.simulationAllowed ? "sim" : "neutral"}>{r.simulationAllowed ? "Allowed" : "Off"}</Tag>}
            />
            <Row
              label="Sample data"
              detail={r.sampleData ? "Local sample data is present. Remove it with npm run seed:sample -- --clear." : "None."}
              state={r.sampleData ? <Tag tone="sim">Present</Tag> : <Tag tone="neutral">None</Tag>}
            />
          </ul>
          <p className="mt-4 text-[11.5px] text-[var(--ink-muted)]">Checked {formatDateTime(r.serverTime)}</p>
        </Card>

        <div className="flex flex-col gap-4">
          <Card title="Stored data">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
              {Object.entries(r.counts).map(([name, count]) => (
                <div key={name}>
                  <dt className="text-[12px] text-[var(--ink-muted)]">{humanize(name.replace(/([A-Z])/g, " $1").toLowerCase())}</dt>
                  <dd className="mt-0.5 font-mono text-[15px] tabular-nums text-[var(--ink)]">{formatCount(count)}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card title="Server commands" subtitle="Run these in ads-backend on the server.">
            <ul className="flex flex-col gap-3 text-[13px]">
              <Command cmd="npm run admin:grant -- you@example.com" note="Give an existing account admin access. Add --revoke to take it away." />
              <Command cmd="npm run seed:sample" note="Fill a local database with 90 days of sample data. Refused in production." />
              <Command cmd="npm run seed:sample -- --clear" note="Remove the sample data again." />
            </ul>
          </Card>
        </div>
      </div>
    </Loading>
  );
}

function Row({ label, detail, state }: { label: string; detail: ReactNode; state: ReactNode }) {
  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <div className="text-[13.5px] text-[var(--ink)]">{label}</div>
        <div className="mt-0.5 text-[12.5px] leading-5 text-[var(--ink-muted)]">{detail}</div>
      </div>
      <div className="shrink-0">{state}</div>
    </li>
  );
}

function Command({ cmd, note }: { cmd: string; note: string }) {
  return (
    <li>
      <code className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-mono text-[12px] text-[var(--ink)]">
        <Icon name="chevronRight" size={12} className="text-[var(--accent)]" />
        {cmd}
      </code>
      <p className="mt-1 text-[12px] text-[var(--ink-muted)]">{note}</p>
    </li>
  );
}
