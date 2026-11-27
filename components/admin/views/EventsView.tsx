"use client";

import { formatCount, formatDay, humanize } from "@/lib/admin/format";
import { useAdminQuery, useRange } from "@/lib/admin/hooks";
import type { AdEventType, EventReport, Series } from "@/lib/admin/types";
import { BarList, DataTable, Legend, LineChart, SERIES } from "../charts";
import { Card, ErrorPanel, Loading, PageTitle, Skeleton, Tag } from "../ui";

const TYPE_NAMES: Record<AdEventType, string> = {
  impression: "Views",
  click: "Clicks",
  play: "Video plays",
  view_25: "Watched 25%",
  view_50: "Watched 50%",
  view_75: "Watched 75%",
  complete: "Finished",
  engagement: "Interactions",
  step: "Game steps",
  conversion: "Conversions",
};

export function EventsView() {
  const { days } = useRange();
  const report = useAdminQuery<EventReport>(`/admin/ad-events?days=${days}`);
  const series = useAdminQuery<Series>(`/admin/series?days=${days}`);
  const r = report.data;
  const s = series.data;

  if (report.error) return <ErrorPanel error={report.error} onRetry={report.reload} />;
  if (!r || !s) return <Skeleton rows={3} />;

  const typeBars = (counts: Partial<Record<AdEventType, number>>) =>
    (Object.entries(counts) as [AdEventType, number][])
      .sort((a, b) => b[1] - a[1])
      .map(([type, value]) => ({ key: type, label: TYPE_NAMES[type] ?? humanize(type), value }));

  return (
    <Loading loading={report.loading || series.loading}>
      <PageTitle
        title="Ad events"
        description="What Ads Garage counts itself, first-hand: views and clicks on the website's ad slots, and how people play with demo ads (video plays, game steps, carousel swipes). Nobody is identified."
      />

      <Card
        title="Views per day"
        subtitle="Website slots and demo ads, the same unit on one scale."
        table={
          <DataTable
            caption="Views per day"
            columns={[
              { key: "day", label: "Day" },
              { key: "website", label: "Website slots", numeric: true },
              { key: "demo", label: "Demo ads", numeric: true },
            ]}
            rows={s.days.map((day, i) => ({ day: formatDay(day), website: formatCount(s.events.website.impressions[i]), demo: formatCount(s.events.demo.impressions[i]) }))}
          />
        }
      >
        <div className="mb-3">
          <Legend
            items={[
              { name: "Website slots", color: SERIES[0] },
              { name: "Demo ads", color: SERIES[1] },
            ]}
          />
        </div>
        <LineChart
          label="Views per day, website slots and demo ads"
          days={s.days}
          series={[
            { name: "Website slots", values: s.events.website.impressions },
            { name: "Demo ads", values: s.events.demo.impressions },
          ]}
          format={formatCount}
          height={240}
        />
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Website slots" subtitle="Real ad placements.">
          <BarList format={formatCount} items={typeBars(r.byType.website)} empty="No website events yet. They arrive once the web app sends them." />
        </Card>
        <Card title="Demo ads" subtitle="Gallery, sandbox and lessons. Never paid.">
          <BarList format={formatCount} items={typeBars(r.byType.demo)} empty="No demo events yet." />
        </Card>
      </div>

      <div className="mt-4">
        <Card title="Most active ads" subtitle="By total events in the range.">
          <DataTable
            caption="Most active ads"
            columns={[
              { key: "ad", label: "Ad or placement" },
              { key: "source", label: "Source" },
              { key: "views", label: "Views", numeric: true },
              { key: "clicks", label: "Clicks", numeric: true },
              { key: "deeper", label: "Plays, steps, finishes", numeric: true },
              { key: "total", label: "All events", numeric: true },
            ]}
            rows={r.topAds.map((ad) => {
              const deeper = (ad.counts.play ?? 0) + (ad.counts.step ?? 0) + (ad.counts.complete ?? 0) + (ad.counts.engagement ?? 0);
              return {
                ad: <span className="font-mono text-[12px]">{ad.adId}</span>,
                source: <Tag tone={ad.source === "website" ? "accent" : "neutral"}>{ad.source === "website" ? "Website" : "Demo"}</Tag>,
                views: formatCount(ad.counts.impression ?? 0),
                clicks: formatCount(ad.counts.click ?? 0),
                deeper: formatCount(deeper),
                total: formatCount(ad.total),
              };
            })}
          />
        </Card>
      </div>
    </Loading>
  );
}
