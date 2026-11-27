"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { formatCount, formatDay, formatMoney, formatMoneyAxis, PLATFORM_NAMES } from "@/lib/admin/format";
import { useAdminQuery, useRange } from "@/lib/admin/hooks";
import type { Overview, PartnerStatus, Series } from "@/lib/admin/types";
import { BarList, DataTable, LineChart, SegmentedBar } from "../charts";
import { Card, Delta, ErrorPanel, Loading, PageTitle, SimulatedTag, Skeleton, StatTile } from "../ui";

const IN_PROGRESS: PartnerStatus[] = ["researching", "applied", "in_review", "approved"];
const STOPPED: PartnerStatus[] = ["paused", "rejected", "on_hold"];

export function OverviewView() {
  const { days } = useRange();
  const overview = useAdminQuery<Overview>(`/admin/overview?days=${days}`);
  const series = useAdminQuery<Series>(`/admin/series?days=${days}`);
  const o = overview.data;
  const s = series.data;

  if (overview.error) return <ErrorPanel error={overview.error} onRetry={overview.reload} />;
  if (!o || !s) return <Skeleton rows={4} />;

  const currency = o.revenue.currency;
  const revenueDaily = s.revenueCents[currency] ?? s.days.map(() => 0);
  const money = (cents: number) => formatMoney(cents, currency);
  const simulatedRevenue = o.revenue.byCurrency.some((t) => t.simulatedCents !== 0);
  const paid = o.users.plans.pro + o.users.plans.ultra;
  const statusCount = (list: PartnerStatus[]) => list.reduce((sum, st) => sum + o.partners.byStatus[st], 0);

  return (
    <Loading loading={overview.loading || series.loading}>
      <PageTitle
        title="Overview"
        description={`The last ${days} days (${formatDay(o.range.from)} to ${formatDay(o.range.to)}), compared with the ${days} days before.`}
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="Revenue"
          subtitle="Money Ads Garage received: subscriptions, publishing fees, booking commission and website ads."
          tags={simulatedRevenue ? <SimulatedTag /> : undefined}
          table={
            <DataTable
              caption="Revenue per day"
              columns={[
                { key: "day", label: "Day" },
                { key: "amount", label: "Revenue", numeric: true },
              ]}
              rows={s.days.map((day, i) => ({ day: formatDay(day), amount: formatMoney(revenueDaily[i], currency, { exact: true }) }))}
            />
          }
        >
          <div className="mb-4 flex flex-wrap items-end gap-x-5 gap-y-2">
            <span className="font-display text-[52px] font-semibold leading-none text-[var(--ink)]">{money(o.revenue.total.current)}</span>
            <Delta trend={o.revenue.total} />
          </div>
          <LineChart label="Revenue per day" days={s.days} series={[{ name: "Revenue", values: revenueDaily }]} format={money} axisFormat={(v) => formatMoneyAxis(v, currency)} height={210} />
          {o.revenue.byCurrency.length > 1 ? (
            <p className="mt-3 text-[12px] text-[var(--ink-muted)]">
              Also received: {o.revenue.byCurrency.filter((t) => t.currency !== currency).map((t) => formatMoney(t.amountCents, t.currency)).join(", ")}.
            </p>
          ) : null}
        </Card>

        <Card title="Plans" subtitle={`${formatCount(paid)} paying, out of ${formatCount(o.users.total)} accounts.`}>
          <SegmentedBar
            format={formatCount}
            parts={[
              { name: "Starter", value: o.users.plans.starter, color: "var(--series-1)" },
              { name: "Pro", value: o.users.plans.pro, color: "var(--series-2)" },
              { name: "Ultra", value: o.users.plans.ultra, color: "var(--series-3)" },
            ]}
          />
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-white/[0.06] pt-5">
            <div>
              <dt className="text-[12px] text-[var(--ink-muted)]">Lessons completed</dt>
              <dd className="mt-1 font-display text-[22px] font-semibold">{formatCount(o.learning.lessonsCompleted.current)}</dd>
              <Delta trend={o.learning.lessonsCompleted} label="" />
            </div>
            <div>
              <dt className="text-[12px] text-[var(--ink-muted)]">Connected ad accounts</dt>
              <dd className="mt-1 font-display text-[22px] font-semibold">
                {formatCount(Object.values(o.campaigns.connectedAccounts).reduce((a, b) => a + (b ?? 0), 0))}
              </dd>
              <span className="text-[12px] text-[var(--ink-muted)]">across {Object.keys(o.campaigns.connectedAccounts).length} platforms</span>
            </div>
          </dl>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="New accounts" value={formatCount(o.users.new.current)} trend={o.users.new} spark={s.signups} />
        <StatTile label="Designs created" value={formatCount(o.designs.new.current)} trend={o.designs.new} spark={s.designs} />
        <StatTile label="Campaigns published" value={formatCount(o.campaigns.new.current)} trend={o.campaigns.new} />
        <StatTile label="AI credits used" value={formatCount(o.ai.credits.current)} trend={o.ai.credits} spark={s.aiCredits} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card
          title="Campaign results on ad platforms"
          subtitle="Views of ads published through Ads Garage. Spend is paid by users to the platforms, not to us."
          tags={o.platforms.simulated ? <SimulatedTag /> : undefined}
          actions={
            <Link href="/admin/campaigns" className="inline-flex items-center gap-1 text-[12px] text-[var(--ink-muted)] hover:text-[var(--ink)]">
              Campaigns <Icon name="arrowRight" size={12} />
            </Link>
          }
          table={
            <DataTable
              caption="Ad platform results per day"
              columns={[
                { key: "day", label: "Day" },
                { key: "impressions", label: "Views", numeric: true },
                { key: "clicks", label: "Clicks", numeric: true },
                { key: "spend", label: "Spend", numeric: true },
              ]}
              rows={s.days.map((day, i) => ({
                day: formatDay(day),
                impressions: formatCount(s.platform.impressions[i]),
                clicks: formatCount(s.platform.clicks[i]),
                spend: formatMoney(s.platform.spendCents[i], "usd"),
              }))}
            />
          }
        >
          <MiniStats
            items={[
              { label: "Views", value: formatCount(o.platforms.impressions.current), trend: o.platforms.impressions },
              { label: "Clicks", value: formatCount(o.platforms.clicks.current), trend: o.platforms.clicks },
              { label: "Conversions", value: formatCount(o.platforms.conversions.current), trend: o.platforms.conversions },
              { label: "Ad spend", value: formatMoney(o.platforms.spendCents.current, "usd"), trend: o.platforms.spendCents },
            ]}
          />
          <LineChart label="Ad platform views per day" days={s.days} series={[{ name: "Views", values: s.platform.impressions }]} format={formatCount} height={180} />
        </Card>

        <Card
          title="Ads on our website"
          subtitle="AdSense earnings from the labelled ad slots on Ads Garage pages."
          tags={o.website.simulated ? <SimulatedTag /> : undefined}
          actions={
            <Link href="/admin/website-ads" className="inline-flex items-center gap-1 text-[12px] text-[var(--ink-muted)] hover:text-[var(--ink)]">
              Website ads <Icon name="arrowRight" size={12} />
            </Link>
          }
          table={
            <DataTable
              caption="Website ad earnings per day"
              columns={[
                { key: "day", label: "Day" },
                { key: "earnings", label: "Earnings", numeric: true },
                { key: "impressions", label: "Ad views", numeric: true },
                { key: "clicks", label: "Clicks", numeric: true },
              ]}
              rows={s.days.map((day, i) => ({
                day: formatDay(day),
                earnings: formatMoney(s.website.earningsCents[i], "usd", { exact: true }),
                impressions: formatCount(s.website.impressions[i]),
                clicks: formatCount(s.website.clicks[i]),
              }))}
            />
          }
        >
          <MiniStats
            items={[
              { label: "Earnings", value: formatMoney(o.website.earningsCents.current, "usd"), trend: o.website.earningsCents },
              { label: "Ad views", value: formatCount(o.website.impressions.current), trend: o.website.impressions },
              { label: "Clicks", value: formatCount(o.website.clicks.current), trend: o.website.clicks },
              { label: "Tracked slot views", value: formatCount(o.adEvents.impressions.current), trend: o.adEvents.impressions },
            ]}
          />
          <LineChart
            label="Website ad earnings per day"
            days={s.days}
            series={[{ name: "Earnings", values: s.website.earningsCents }]}
            format={(v) => formatMoney(v, "usd")}
            axisFormat={(v) => formatMoneyAxis(v, "usd")}
            height={180}
          />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="Ad partner onboarding"
          subtitle={`${o.partners.total} companies on the map, ${o.partners.verified} confirmed in research.`}
          actions={
            <Link href="/admin/partners" className="inline-flex items-center gap-1 text-[12px] text-[var(--ink-muted)] hover:text-[var(--ink)]">
              Manage partners <Icon name="arrowRight" size={12} />
            </Link>
          }
        >
          <SegmentedBar
            format={formatCount}
            parts={[
              { name: "Not started", value: o.partners.byStatus.not_started, color: "var(--status-idle)" },
              { name: "In progress", value: statusCount(IN_PROGRESS), color: "var(--series-1)" },
              { name: "Live", value: o.partners.byStatus.live, color: "var(--status-good)" },
              { name: "Paused, rejected or on hold", value: statusCount(STOPPED), color: "var(--status-critical)" },
            ]}
          />
          <div className="mt-6 grid gap-x-8 gap-y-3 border-t border-white/[0.06] pt-5 sm:grid-cols-2">
            {o.partners.byCategory.map((c) => (
              <div key={c.category} className="flex items-center justify-between gap-3 text-[13px]">
                <span className="text-[var(--ink-secondary)]">{CATEGORY_SHORT[c.category]}</span>
                <span className="font-mono text-[12px] tabular-nums text-[var(--ink-muted)]">
                  <span className="text-[var(--ink)]">{c.live}</span> live · {c.inProgress} in progress · {c.total}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Connected ad accounts" subtitle="Users' own ad accounts linked to Ads Garage, by platform.">
          <BarList
            format={formatCount}
            empty="No user has connected an ad account yet."
            items={Object.entries(o.campaigns.connectedAccounts)
              .map(([platform, count]) => ({ key: platform, label: PLATFORM_NAMES[platform] ?? platform, value: count ?? 0 }))
              .sort((a, b) => b.value - a.value)}
          />
        </Card>
      </div>
    </Loading>
  );
}

const CATEGORY_SHORT: Record<string, string> = {
  digital: "Digital platforms",
  mobile: "Mobile and game ads",
  billboard_marketplace: "Billboard marketplaces",
  billboard_owner: "Billboard owners",
  tv: "TV and streaming",
  cinema_audio: "Cinema and audio",
};

function MiniStats({ items }: { items: { label: string; value: string; trend: Overview["users"]["new"] }[] }) {
  return (
    <dl className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="truncate text-[12px] text-[var(--ink-muted)]">{item.label}</dt>
          <dd className="mt-1 font-display text-[20px] font-semibold leading-none text-[var(--ink)]">{item.value}</dd>
          <dd className="mt-1.5">
            <Delta trend={item.trend} label="" />
          </dd>
        </div>
      ))}
    </dl>
  );
}
