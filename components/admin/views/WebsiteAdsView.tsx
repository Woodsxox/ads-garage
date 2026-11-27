"use client";

import { api } from "@/lib/admin/api";
import { formatCount, formatDay, formatMoney, formatMoneyAxis, formatPercent } from "@/lib/admin/format";
import { useAdminQuery, useRange } from "@/lib/admin/hooks";
import type { Series, SyncResult, WebsiteReport } from "@/lib/admin/types";
import { DataTable, LineChart } from "../charts";
import { ActionButton, Card, ErrorPanel, Loading, PageTitle, SimulatedTag, Skeleton, StatTile, Tag } from "../ui";

export function WebsiteAdsView() {
  const { days } = useRange();
  const report = useAdminQuery<WebsiteReport>(`/admin/website-ads?days=${days}`);
  const series = useAdminQuery<Series>(`/admin/series?days=${days}`);
  const r = report.data;
  const s = series.data;

  if (report.error) return <ErrorPanel error={report.error} onRetry={report.reload} />;
  if (!r || !s) return <Skeleton rows={3} />;

  const ctr = r.totals.impressions ? r.totals.clicks / r.totals.impressions : 0;
  const rpm = r.totals.impressions ? (r.totals.earningsCents / r.totals.impressions) * 1000 : 0;
  const sync = async () => {
    const result = await api<SyncResult>("/admin/website-ads/sync?days=7", { method: "POST" });
    report.reload();
    series.reload();
    return result.imported ? `Imported ${result.rows} unit-days${result.simulated ? " (simulated)" : ""}.` : (result.reason ?? "Nothing imported.");
  };

  return (
    <Loading loading={report.loading || series.loading}>
      <PageTitle
        title="Website ads"
        description="Real ads in the labelled slots on Ads Garage pages (home, gallery, guide and blog). They earn per view and per click, under the ad network's own rules."
        actions={<ActionButton onClick={sync}>Sync last 7 days</ActionButton>}
      />

      <Card
        title="AdSense connection"
        tags={r.provider.simulated ? <SimulatedTag /> : r.provider.connected ? <Tag tone="good">Connected</Tag> : <Tag tone="warn">Not connected</Tag>}
      >
        <div className="grid gap-4 text-[13px] sm:grid-cols-3">
          <div>
            <div className="text-[12px] text-[var(--ink-muted)]">Publisher account</div>
            <div className="mt-1 font-mono text-[var(--ink)]">{r.provider.accountId ?? "Not set (ADSENSE_ACCOUNT_ID)"}</div>
          </div>
          <div className="sm:col-span-2">
            <div className="text-[12px] text-[var(--ink-muted)]">Status</div>
            <div className="mt-1 text-[var(--ink-secondary)]">{r.provider.note}</div>
          </div>
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Earnings" value={formatMoney(r.totals.earningsCents, "usd")} tags={r.totals.simulated ? <SimulatedTag /> : undefined} spark={s.website.earningsCents} />
        <StatTile label="Ad views" value={formatCount(r.totals.impressions)} spark={s.website.impressions} />
        <StatTile label="Click rate" value={formatPercent(ctr, 2)} hint={`${formatCount(r.totals.clicks)} clicks`} />
        <StatTile label="Earnings per 1,000 views" value={formatMoney(rpm, "usd", { exact: true })} hint="RPM" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card
          title="Earnings per day"
          table={
            <DataTable
              caption="Website ad earnings per day"
              columns={[
                { key: "day", label: "Day" },
                { key: "earnings", label: "Earnings", numeric: true },
              ]}
              rows={s.days.map((day, i) => ({ day: formatDay(day), earnings: formatMoney(s.website.earningsCents[i], "usd", { exact: true }) }))}
            />
          }
        >
          <LineChart label="Website ad earnings per day" days={s.days} series={[{ name: "Earnings", values: s.website.earningsCents }]} format={(v) => formatMoney(v, "usd")} axisFormat={(v) => formatMoneyAxis(v, "usd")} />
        </Card>
        <Card
          title="Slot views we tracked ourselves"
          subtitle="Counted by Ads Garage when a labelled slot is shown or clicked. It won't match the network exactly, which is normal."
          table={
            <DataTable
              caption="Tracked slot views per day"
              columns={[
                { key: "day", label: "Day" },
                { key: "views", label: "Views", numeric: true },
                { key: "clicks", label: "Clicks", numeric: true },
              ]}
              rows={s.days.map((day, i) => ({ day: formatDay(day), views: formatCount(s.events.website.impressions[i]), clicks: formatCount(s.events.website.clicks[i]) }))}
            />
          }
        >
          <LineChart label="Tracked slot views per day" days={s.days} series={[{ name: "Slot views", values: s.events.website.impressions }]} format={formatCount} />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="By ad unit" subtitle="As the network reports it.">
          <DataTable
            caption="Earnings by ad unit"
            columns={[
              { key: "unit", label: "Ad unit" },
              { key: "views", label: "Views", numeric: true },
              { key: "ctr", label: "Click rate", numeric: true },
              { key: "rpm", label: "RPM", numeric: true },
              { key: "earnings", label: "Earnings", numeric: true },
            ]}
            rows={r.units.map((u) => ({
              unit: <span className="font-mono text-[12px]">{u.adUnit}</span>,
              views: formatCount(u.impressions),
              ctr: formatPercent(u.impressions ? u.clicks / u.impressions : 0, 2),
              rpm: formatMoney(u.rpmCents, u.currency, { exact: true }),
              earnings: formatMoney(u.earningsCents, u.currency, { exact: true }),
            }))}
          />
        </Card>
        <Card title="By placement" subtitle="Our own counts per slot.">
          <DataTable
            caption="Tracked views by placement"
            columns={[
              { key: "placement", label: "Placement" },
              { key: "views", label: "Views", numeric: true },
              { key: "clicks", label: "Clicks", numeric: true },
              { key: "ctr", label: "Click rate", numeric: true },
            ]}
            rows={r.placements.map((p) => ({
              placement: <span className="font-mono text-[12px]">{p.placement}</span>,
              views: formatCount(p.impressions),
              clicks: formatCount(p.clicks),
              ctr: formatPercent(p.impressions ? p.clicks / p.impressions : 0, 2),
            }))}
          />
        </Card>
      </div>
    </Loading>
  );
}
