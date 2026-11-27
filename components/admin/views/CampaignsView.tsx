"use client";

import { api } from "@/lib/admin/api";
import { formatCount, formatDay, formatMoney, formatPercent, humanize, PLATFORM_NAMES } from "@/lib/admin/format";
import { useAdminQuery, useRange } from "@/lib/admin/hooks";
import type { CampaignReport, Series, SyncResult } from "@/lib/admin/types";
import { BarList, DataTable, LineChart } from "../charts";
import { ActionButton, Card, ErrorPanel, Loading, PageTitle, SimulatedTag, Skeleton, StatTile, Tag } from "../ui";

const STATUS_TONE = { running: "good", approved: "accent", in_review: "sim", paused: "warn", draft: "neutral" } as const;

export function CampaignsView() {
  const { days } = useRange();
  const report = useAdminQuery<CampaignReport>(`/admin/campaigns?days=${days}`);
  const series = useAdminQuery<Series>(`/admin/series?days=${days}`);
  const r = report.data;
  const s = series.data;

  if (report.error) return <ErrorPanel error={report.error} onRetry={report.reload} />;
  if (!r || !s) return <Skeleton rows={3} />;

  const totals = r.byPlatform.reduce(
    (acc, p) => ({ impressions: acc.impressions + p.impressions, clicks: acc.clicks + p.clicks, conversions: acc.conversions + p.conversions, spend: acc.spend + p.spendCents }),
    { impressions: 0, clicks: 0, conversions: 0, spend: 0 },
  );
  const sync = async () => {
    const result = await api<SyncResult>("/admin/campaigns/sync?days=7", { method: "POST" });
    report.reload();
    series.reload();
    return result.imported ? `Imported ${result.rows} campaign-days${result.simulated ? " (simulated)" : ""}.` : (result.reason ?? "Nothing imported.");
  };
  const sim = r.connectorSimulated ? <SimulatedTag /> : undefined;

  return (
    <Loading loading={report.loading || series.loading}>
      <PageTitle
        title="Campaigns"
        description="Ads users published through Ads Garage to Google, YouTube, TikTok and Meta, with each platform's daily results. Pro users pay the platform directly; Ads Garage earns the plan and publishing fee."
        actions={<ActionButton onClick={sync}>Sync last 7 days</ActionButton>}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Views" value={formatCount(totals.impressions)} tags={sim} spark={s.platform.impressions} />
        <StatTile label="Clicks" value={formatCount(totals.clicks)} hint={`Click rate ${formatPercent(totals.impressions ? totals.clicks / totals.impressions : 0, 2)}`} spark={s.platform.clicks} />
        <StatTile label="Conversions" value={formatCount(totals.conversions)} spark={s.platform.conversions} />
        <StatTile label="Ad spend by users" value={formatMoney(totals.spend, "usd")} hint="Paid to the platforms" spark={s.platform.spendCents} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="Views and clicks per day"
          subtitle="Two measures on very different scales, so each gets its own chart."
          tags={sim}
          table={
            <DataTable
              caption="Platform results per day"
              columns={[
                { key: "day", label: "Day" },
                { key: "views", label: "Views", numeric: true },
                { key: "clicks", label: "Clicks", numeric: true },
                { key: "conversions", label: "Conversions", numeric: true },
                { key: "spend", label: "Spend", numeric: true },
              ]}
              rows={s.days.map((day, i) => ({
                day: formatDay(day),
                views: formatCount(s.platform.impressions[i]),
                clicks: formatCount(s.platform.clicks[i]),
                conversions: formatCount(s.platform.conversions[i]),
                spend: formatMoney(s.platform.spendCents[i], "usd", { exact: true }),
              }))}
            />
          }
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-[12px] text-[var(--ink-muted)]">Views</p>
              <LineChart label="Views per day" days={s.days} series={[{ name: "Views", values: s.platform.impressions }]} format={formatCount} height={190} />
            </div>
            <div>
              <p className="mb-2 text-[12px] text-[var(--ink-muted)]">Clicks</p>
              <LineChart label="Clicks per day" days={s.days} series={[{ name: "Clicks", values: s.platform.clicks }]} format={formatCount} height={190} />
            </div>
          </div>
        </Card>

        <Card title="Spend by platform" subtitle="Where users' ad money went.">
          <BarList
            format={(v) => formatMoney(v, "usd")}
            empty="No campaign results in this range. Publish a campaign, then sync."
            items={[...r.byPlatform]
              .sort((a, b) => b.spendCents - a.spendCents)
              .map((p) => ({ key: p.platformId, label: PLATFORM_NAMES[p.platformId] ?? p.platformId, value: p.spendCents, note: `${p.campaigns} campaigns` }))}
          />
        </Card>
      </div>

      <div className="mt-4">
        <Card title="All campaigns" subtitle={`The ${r.items.length} most recent, with results for the selected range.`}>
          {r.items.length === 0 ? (
            <p className="py-6 text-[13px] text-[var(--ink-muted)]">No campaigns yet. They appear when a Pro user publishes from the Integrations page.</p>
          ) : (
            <DataTable
              caption="Campaigns"
              columns={[
                { key: "name", label: "Campaign" },
                { key: "platform", label: "Platform" },
                { key: "status", label: "Status" },
                { key: "owner", label: "Account" },
                { key: "views", label: "Views", numeric: true },
                { key: "ctr", label: "Click rate", numeric: true },
                { key: "conversions", label: "Conv.", numeric: true },
                { key: "spend", label: "Spend", numeric: true },
              ]}
              rows={r.items.map((c) => ({
                name: (
                  <div className="min-w-[160px]">
                    <div className="text-[var(--ink)]">{c.name}</div>
                    <div className="text-[11.5px] text-[var(--ink-muted)]">
                      {c.designName} · {formatDay(c.startDate)}–{formatDay(c.endDate)}
                    </div>
                  </div>
                ),
                platform: PLATFORM_NAMES[c.platformId] ?? c.platformId,
                status: <Tag tone={STATUS_TONE[c.status]}>{humanize(c.status)}</Tag>,
                owner: <span className="text-[var(--ink-secondary)]">{c.userEmail ?? "Deleted account"}</span>,
                views: formatCount(c.impressions),
                ctr: formatPercent(c.ctr, 2),
                conversions: formatCount(c.conversions),
                spend: formatMoney(c.spendCents, "usd", { exact: true }),
              }))}
            />
          )}
        </Card>
      </div>
    </Loading>
  );
}
