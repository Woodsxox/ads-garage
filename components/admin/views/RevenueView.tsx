"use client";

import { formatCount, formatDateTime, formatDay, formatMoney, formatMoneyAxis, STREAM_NAMES } from "@/lib/admin/format";
import { useAdminQuery, useRange } from "@/lib/admin/hooks";
import type { RevenueReport, Series } from "@/lib/admin/types";
import { BarList, DataTable, LineChart } from "../charts";
import { Card, ErrorPanel, Loading, PageTitle, SimulatedTag, Skeleton, StatTile, Tag } from "../ui";

export function RevenueView() {
  const { days } = useRange();
  const report = useAdminQuery<RevenueReport>(`/admin/revenue?days=${days}`);
  const series = useAdminQuery<Series>(`/admin/series?days=${days}`);
  const r = report.data;
  const s = series.data;

  if (report.error) return <ErrorPanel error={report.error} onRetry={report.reload} />;
  if (!r || !s) return <Skeleton rows={3} />;

  const main = r.totals[0] ?? { currency: "usd", amountCents: 0, simulatedCents: 0 };
  const money = (cents: number) => formatMoney(cents, main.currency);
  const daily = s.revenueCents[main.currency] ?? s.days.map(() => 0);
  const streams = r.byStream.filter((x) => x.currency === main.currency).sort((a, b) => b.amountCents - a.amountCents);
  const real = main.amountCents - main.simulatedCents;

  return (
    <Loading loading={report.loading || series.loading}>
      <PageTitle
        title="Revenue"
        description="Every payment and refund Ads Garage records. Stripe subscription payments and refunds arrive by webhook; website ad earnings arrive when AdSense is synced."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Received in range" value={money(main.amountCents)} tags={main.simulatedCents ? <SimulatedTag /> : undefined} hint={`${formatDay(r.range.from)} to ${formatDay(r.range.to)}`} />
        <StatTile label="From real payments" value={money(real)} hint="Excludes simulated and sample money" />
        <StatTile label="Active paid subscriptions" value={formatCount(r.activePaidSubscriptions)} hint="Pro and Ultra, including grace periods" />
        <StatTile label="Revenue streams" value={formatCount(streams.length)} hint="With money in this range" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="Revenue per day"
          subtitle={`In ${main.currency.toUpperCase()}. Refunds count as negative.`}
          table={
            <DataTable
              caption="Revenue per day"
              columns={[
                { key: "day", label: "Day" },
                { key: "amount", label: "Revenue", numeric: true },
              ]}
              rows={s.days.map((day, i) => ({ day: formatDay(day), amount: formatMoney(daily[i], main.currency, { exact: true }) }))}
            />
          }
        >
          <LineChart label="Revenue per day" days={s.days} series={[{ name: "Revenue", values: daily }]} format={money} axisFormat={(v) => formatMoneyAxis(v, main.currency)} height={260} />
        </Card>

        <Card title="By stream" subtitle="Where the money comes from.">
          <BarList
            format={money}
            empty="No revenue in this range yet."
            items={streams.map((x) => ({ key: x.stream, label: STREAM_NAMES[x.stream] ?? x.stream, value: x.amountCents, note: `${x.entries}×` }))}
          />
          {r.totals.length > 1 ? (
            <p className="mt-4 text-[12px] text-[var(--ink-muted)]">
              Other currencies: {r.totals.slice(1).map((t) => formatMoney(t.amountCents, t.currency)).join(", ")}
            </p>
          ) : null}
        </Card>
      </div>

      <div className="mt-4">
        <Card title="Latest entries" subtitle="The 25 most recent payments and refunds, newest first.">
          {r.recent.length === 0 ? (
            <p className="py-6 text-[13px] text-[var(--ink-muted)]">Nothing recorded yet. Payments appear here once Stripe is configured and its webhook sends invoice.paid.</p>
          ) : (
            <DataTable
              caption="Latest revenue entries"
              columns={[
                { key: "when", label: "When" },
                { key: "stream", label: "Stream" },
                { key: "description", label: "Description" },
                { key: "user", label: "Account" },
                { key: "amount", label: "Amount", numeric: true },
              ]}
              rows={r.recent.map((e) => ({
                when: <span className="whitespace-nowrap text-[var(--ink-secondary)]">{formatDateTime(e.occurredAt)}</span>,
                stream: STREAM_NAMES[e.stream] ?? e.stream,
                description: (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {e.description}
                    {e.sample ? <Tag tone="sim">Sample</Tag> : e.simulated ? <SimulatedTag /> : null}
                  </span>
                ),
                user: <span className="text-[var(--ink-secondary)]">{e.userEmail ?? "—"}</span>,
                amount: <span className={e.amountCents < 0 ? "text-[#ff8b8b]" : ""}>{formatMoney(e.amountCents, e.currency, { exact: true })}</span>,
              }))}
            />
          )}
        </Card>
      </div>
    </Loading>
  );
}
