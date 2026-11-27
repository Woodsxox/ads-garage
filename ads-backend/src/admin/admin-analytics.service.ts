import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository, type SelectQueryBuilder } from 'typeorm';
import { AiUsage } from '../ai/ai-usage.entity.js';
import { SAMPLE_EMAIL_DOMAIN, SAMPLE_REFERENCE_PREFIX, type AdEventType, type RevenueStream } from '../analytics/analytics.constants.js';
import { AdEvent, PlatformMetricsDaily, RevenueEntry, WebsiteAdEarningsDaily } from '../analytics/analytics.entities.js';
import { WebsiteAdsProvider, type WebsiteAdsStatus } from '../analytics/website-ads.provider.js';
import { bucketByDay, changePct, dayOf, endOfDay, lastDays, startOfDay } from '../common/util/days.js';
import type { AppConfig } from '../config/configuration.js';
import { Campaign, ConnectedAccount } from '../integrations/integrations.entities.js';
import { PlatformConnector } from '../integrations/platform-connector.js';
import type { PlatformId } from '../integrations/platforms.js';
import { LessonProgress } from '../learning/learning.entities.js';
import { PLAN_IDS, type PlanId } from '../plans/plan-catalog.js';
import { ENTITLED_STATUSES, Subscription } from '../plans/subscription.entity.js';
import { Project } from '../projects/project.entity.js';
import { User } from '../users/user.entity.js';
import { PartnersService } from './partners/partners.service.js';

/** A count with the same-length period before it, so the dashboard can show the trend. */
export interface Trend {
  current: number;
  previous: number;
  /** Percent change, or null when the previous period was zero. */
  changePct: number | null;
}

export interface MoneyTotal {
  currency: string;
  amountCents: number;
  /** The part of `amountCents` that came from a simulation. */
  simulatedCents: number;
}

export interface Range {
  days: string[];
  from: string;
  to: string;
  previous: { from: string; to: string };
}

const num = (value: unknown): number => Number(value ?? 0) || 0;
const trend = (current: number, previous: number): Trend => ({ current, previous, changePct: changePct(current, previous) });

/** Escapes LIKE wildcards in user input so a search for `a_b` means exactly that. */
const likeEscape = (value: string): string => value.replace(/[\\%_]/g, (c) => `\\${c}`);

/** The queries behind the admin dashboard. Read-only. */
@Injectable()
export class AdminAnalyticsService {
  constructor(
    private readonly config: ConfigService<AppConfig, true>,
    private readonly connector: PlatformConnector,
    private readonly websiteAds: WebsiteAdsProvider,
    private readonly partners: PartnersService,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Subscription) private readonly subscriptions: Repository<Subscription>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(Campaign) private readonly campaigns: Repository<Campaign>,
    @InjectRepository(ConnectedAccount) private readonly accounts: Repository<ConnectedAccount>,
    @InjectRepository(AiUsage) private readonly aiUsage: Repository<AiUsage>,
    @InjectRepository(LessonProgress) private readonly lessons: Repository<LessonProgress>,
    @InjectRepository(AdEvent) private readonly events: Repository<AdEvent>,
    @InjectRepository(PlatformMetricsDaily) private readonly platformMetrics: Repository<PlatformMetricsDaily>,
    @InjectRepository(WebsiteAdEarningsDaily) private readonly websiteEarnings: Repository<WebsiteAdEarningsDaily>,
    @InjectRepository(RevenueEntry) private readonly revenue: Repository<RevenueEntry>,
  ) {}

  range(count: number, now = new Date()): Range {
    const days = lastDays(count, now);
    const previous = lastDays(count, new Date(startOfDay(days[0]).getTime() - 1));
    return { days, from: days[0], to: days[days.length - 1], previous: { from: previous[0], to: previous[previous.length - 1] } };
  }

  /* ───────────── overview ───────────── */

  async overview(count: number, now = new Date()) {
    const r = this.range(count, now);
    const inRange = Between(startOfDay(r.from), endOfDay(r.to));
    const inPrevious = Between(startOfDay(r.previous.from), endOfDay(r.previous.to));

    const [totalUsers, newUsers, prevUsers, paid] = await Promise.all([
      this.users.count(),
      this.users.countBy({ createdAt: inRange }),
      this.users.countBy({ createdAt: inPrevious }),
      this.subscriptions.find({ select: { planId: true }, where: { status: In([...ENTITLED_STATUSES]) } }),
    ]);
    const plans = Object.fromEntries(PLAN_IDS.map((id) => [id, 0])) as Record<PlanId, number>;
    for (const sub of paid) plans[sub.planId] += 1;
    plans.starter = Math.max(0, totalUsers - paid.length);

    const [designs, newDesigns, prevDesigns, campaigns, newCampaigns, prevCampaigns, accounts] = await Promise.all([
      this.projects.count(),
      this.projects.countBy({ createdAt: inRange }),
      this.projects.countBy({ createdAt: inPrevious }),
      this.campaigns.count(),
      this.campaigns.countBy({ submittedAt: inRange }),
      this.campaigns.countBy({ submittedAt: inPrevious }),
      this.accounts.find({ select: { platformId: true } }),
    ]);
    const connected: Partial<Record<PlatformId, number>> = {};
    for (const account of accounts) connected[account.platformId] = (connected[account.platformId] ?? 0) + 1;

    const [aiNow, aiPrev, lessonsNow, lessonsPrev] = await Promise.all([
      this.sum(this.aiUsage.createQueryBuilder('u').where({ createdAt: inRange }), 'u.credits'),
      this.sum(this.aiUsage.createQueryBuilder('u').where({ createdAt: inPrevious }), 'u.credits'),
      this.lessons.countBy({ completedAt: inRange }),
      this.lessons.countBy({ completedAt: inPrevious }),
    ]);

    const [revenueNow, revenuePrev] = await Promise.all([this.moneyIn(r.from, r.to), this.moneyIn(r.previous.from, r.previous.to)]);
    const main = revenueNow[0]?.currency ?? revenuePrev[0]?.currency ?? 'usd';
    const pick = (totals: MoneyTotal[]) => totals.find((t) => t.currency === main)?.amountCents ?? 0;

    const [platformNow, platformPrev, websiteNow, websitePrev, eventsNow, eventsPrev] = await Promise.all([
      this.platformTotals(r.from, r.to),
      this.platformTotals(r.previous.from, r.previous.to),
      this.websiteTotals(r.from, r.to),
      this.websiteTotals(r.previous.from, r.previous.to),
      this.eventTotals(r.from, r.to),
      this.eventTotals(r.previous.from, r.previous.to),
    ]);

    return {
      range: r,
      users: { total: totalUsers, new: trend(newUsers, prevUsers), plans },
      revenue: { currency: main, total: trend(pick(revenueNow), pick(revenuePrev)), byCurrency: revenueNow },
      designs: { total: designs, new: trend(newDesigns, prevDesigns) },
      campaigns: { total: campaigns, new: trend(newCampaigns, prevCampaigns), connectedAccounts: connected },
      ai: { credits: trend(aiNow, aiPrev) },
      learning: { lessonsCompleted: trend(lessonsNow, lessonsPrev) },
      platforms: {
        impressions: trend(platformNow.impressions, platformPrev.impressions),
        clicks: trend(platformNow.clicks, platformPrev.clicks),
        conversions: trend(platformNow.conversions, platformPrev.conversions),
        spendCents: trend(platformNow.spendCents, platformPrev.spendCents),
        simulated: platformNow.simulated,
      },
      website: {
        earningsCents: trend(websiteNow.earningsCents, websitePrev.earningsCents),
        impressions: trend(websiteNow.impressions, websitePrev.impressions),
        clicks: trend(websiteNow.clicks, websitePrev.clicks),
        simulated: websiteNow.simulated,
      },
      adEvents: { impressions: trend(eventsNow.impression, eventsPrev.impression), clicks: trend(eventsNow.click, eventsPrev.click) },
      partners: await this.partners.summary(),
      sampleData: await this.hasSampleData(),
    };
  }

  /* ───────────── daily series ───────────── */

  async series(count: number, now = new Date()) {
    const r = this.range(count, now);
    const start = startOfDay(r.from);
    const end = endOfDay(r.to);
    const blank = (): number[] => Array.from({ length: r.days.length }, () => 0);
    const at = new Map(r.days.map((day, i) => [day, i]));

    const [users, designs, ai] = await Promise.all([
      this.users.find({ select: { createdAt: true }, where: { createdAt: Between(start, end) } }),
      this.projects.find({ select: { createdAt: true }, where: { createdAt: Between(start, end) } }),
      this.aiUsage.find({ select: { createdAt: true, credits: true }, where: { createdAt: Between(start, end) } }),
    ]);

    const revenue: Record<string, number[]> = {};
    for (const row of await this.byDay(this.revenue, 'e', r, ['e.currency AS currency'], ['SUM(e.amountCents) AS amount'], ['e.currency'])) {
      (revenue[row.currency] ??= blank())[at.get(row.day)!] += num(row.amount);
    }

    const platform = { impressions: blank(), clicks: blank(), conversions: blank(), spendCents: blank() };
    for (const row of await this.byDay(this.platformMetrics, 'm', r, [], [
      'SUM(m.impressions) AS impressions',
      'SUM(m.clicks) AS clicks',
      'SUM(m.conversions) AS conversions',
      'SUM(m.spendCents) AS spend',
    ])) {
      const i = at.get(row.day)!;
      platform.impressions[i] = num(row.impressions);
      platform.clicks[i] = num(row.clicks);
      platform.conversions[i] = num(row.conversions);
      platform.spendCents[i] = num(row.spend);
    }

    const website = { earningsCents: blank(), impressions: blank(), clicks: blank() };
    for (const row of await this.byDay(this.websiteEarnings, 'w', r, [], [
      'SUM(w.earningsCents) AS earnings',
      'SUM(w.impressions) AS impressions',
      'SUM(w.clicks) AS clicks',
    ])) {
      const i = at.get(row.day)!;
      website.earningsCents[i] = num(row.earnings);
      website.impressions[i] = num(row.impressions);
      website.clicks[i] = num(row.clicks);
    }

    const events = { website: { impressions: blank(), clicks: blank() }, demo: { impressions: blank(), clicks: blank(), engagements: blank() } };
    for (const row of await this.byDay(this.events, 'a', r, ['a.source AS source', 'a.type AS type'], ['COUNT(*) AS n'], ['a.source', 'a.type'])) {
      const i = at.get(row.day)!;
      const n = num(row.n);
      const bucket = row.source === 'website' ? events.website : events.demo;
      if (row.type === 'impression') bucket.impressions[i] += n;
      else if (row.type === 'click') bucket.clicks[i] += n;
      else if (row.source === 'demo') events.demo.engagements[i] += n;
    }

    return {
      days: r.days,
      signups: bucketByDay(r.days, users.map((u) => u.createdAt)),
      designs: bucketByDay(r.days, designs.map((p) => p.createdAt)),
      aiCredits: bucketByDay(r.days, ai.map((u) => u.createdAt), ai.map((u) => u.credits)),
      revenueCents: revenue,
      platform,
      website,
      events,
    };
  }

  /* ───────────── users ───────────── */

  async userList(input: { q?: string; page: number; pageSize: number }, now = new Date()) {
    const query = this.users.createQueryBuilder('u').orderBy('u.createdAt', 'DESC');
    const q = input.q?.trim().toLowerCase();
    // Emails are stored lower-cased, so a plain LIKE matches on both databases.
    if (q) query.where("u.email LIKE :q ESCAPE '\\'", { q: `%${likeEscape(q)}%` });
    const [rows, total] = await query.skip((input.page - 1) * input.pageSize).take(input.pageSize).getManyAndCount();
    const ids = rows.map((u) => u.id);
    if (ids.length === 0) return { items: [], total, page: input.page, pageSize: input.pageSize };

    const period = dayOf(now).slice(0, 7);
    const [subs, designCounts, campaignCounts, credits] = await Promise.all([
      this.subscriptions.findBy({ userId: In(ids) }),
      this.countPerUser(this.projects, ids),
      this.countPerUser(this.campaigns, ids),
      this.aiUsage
        .createQueryBuilder('a')
        .select('a.userId', 'userId')
        .addSelect('SUM(a.credits)', 'credits')
        .where({ userId: In(ids), period })
        .groupBy('a.userId')
        .getRawMany<{ userId: string; credits: string }>(),
    ]);
    const subBy = new Map(subs.map((s) => [s.userId, s]));
    const creditBy = new Map(credits.map((c) => [c.userId, num(c.credits)]));

    return {
      items: rows.map((u) => {
        const sub = subBy.get(u.id);
        const entitled = sub && ENTITLED_STATUSES.includes(sub.status);
        return {
          id: u.id,
          email: u.email,
          displayName: u.displayName,
          role: u.role,
          plan: entitled ? sub.planId : ('starter' as PlanId),
          /** `manual` when an admin set the plan without payment. */
          planSource: entitled ? (sub.providerSubscriptionId ? 'paid' : 'manual') : null,
          subscriptionStatus: sub?.status ?? null,
          createdAt: u.createdAt.toISOString(),
          designs: designCounts.get(u.id) ?? 0,
          campaigns: campaignCounts.get(u.id) ?? 0,
          aiCreditsThisMonth: creditBy.get(u.id) ?? 0,
          sample: u.email.endsWith(`@${SAMPLE_EMAIL_DOMAIN}`),
        };
      }),
      total,
      page: input.page,
      pageSize: input.pageSize,
    };
  }

  /* ───────────── campaigns ───────────── */

  async campaignReport(count: number, now = new Date()) {
    const r = this.range(count, now);
    const rows = await this.campaigns.find({ order: { submittedAt: 'DESC' }, take: 200 });
    const emails = new Map(
      (rows.length ? await this.users.find({ select: { id: true, email: true }, where: { id: In([...new Set(rows.map((c) => c.userId))]) } }) : []).map(
        (u) => [u.id, u.email],
      ),
    );
    const metrics = await this.platformMetrics
      .createQueryBuilder('m')
      .select('m.campaignId', 'campaignId')
      .addSelect('SUM(m.impressions)', 'impressions')
      .addSelect('SUM(m.clicks)', 'clicks')
      .addSelect('SUM(m.views)', 'views')
      .addSelect('SUM(m.conversions)', 'conversions')
      .addSelect('SUM(m.spendCents)', 'spend')
      .where('m.day >= :from AND m.day <= :to', { from: r.from, to: r.to })
      .groupBy('m.campaignId')
      .getRawMany<Record<string, string>>();
    const byCampaign = new Map(metrics.map((m) => [m.campaignId, m]));

    const items = rows.map((c) => {
      const m = byCampaign.get(c.id);
      const impressions = num(m?.impressions);
      const clicks = num(m?.clicks);
      return {
        id: c.id,
        name: c.name,
        platformId: c.platformId,
        status: this.connector.statusOf(c, now),
        userEmail: emails.get(c.userId) ?? null,
        designName: c.designName,
        objective: c.objective,
        dailyBudgetCents: c.dailyBudgetCents,
        startDate: c.startDate,
        endDate: c.endDate,
        submittedAt: c.submittedAt.toISOString(),
        simulated: c.simulated,
        impressions,
        clicks,
        views: num(m?.views),
        conversions: num(m?.conversions),
        spendCents: num(m?.spend),
        ctr: impressions ? clicks / impressions : 0,
      };
    });

    const platforms = new Map<PlatformId, { platformId: PlatformId; campaigns: number; impressions: number; clicks: number; conversions: number; spendCents: number }>();
    for (const item of items) {
      const p = platforms.get(item.platformId) ?? { platformId: item.platformId, campaigns: 0, impressions: 0, clicks: 0, conversions: 0, spendCents: 0 };
      p.campaigns += 1;
      p.impressions += item.impressions;
      p.clicks += item.clicks;
      p.conversions += item.conversions;
      p.spendCents += item.spendCents;
      platforms.set(item.platformId, p);
    }
    return { range: r, connectorSimulated: this.connector.simulated, byPlatform: [...platforms.values()], items };
  }

  /* ───────────── website ads ───────────── */

  async websiteReport(count: number, now = new Date()) {
    const r = this.range(count, now);
    const units = await this.websiteEarnings
      .createQueryBuilder('w')
      .select('w.network', 'network')
      .addSelect('w.adUnit', 'adUnit')
      .addSelect('SUM(w.pageViews)', 'pageViews')
      .addSelect('SUM(w.impressions)', 'impressions')
      .addSelect('SUM(w.clicks)', 'clicks')
      .addSelect('SUM(w.earningsCents)', 'earnings')
      .addSelect('MAX(w.currency)', 'currency')
      .where('w.day >= :from AND w.day <= :to', { from: r.from, to: r.to })
      .groupBy('w.network')
      .addGroupBy('w.adUnit')
      .getRawMany<Record<string, string>>();
    const placements = await this.events
      .createQueryBuilder('a')
      .select('a.adId', 'adId')
      .addSelect('a.type', 'type')
      .addSelect('COUNT(*)', 'n')
      .where("a.source = 'website' AND a.day >= :from AND a.day <= :to", { from: r.from, to: r.to })
      .groupBy('a.adId')
      .addGroupBy('a.type')
      .getRawMany<{ adId: string; type: AdEventType; n: string }>();
    const tracked = new Map<string, { placement: string; impressions: number; clicks: number }>();
    for (const row of placements) {
      const entry = tracked.get(row.adId) ?? { placement: row.adId, impressions: 0, clicks: 0 };
      if (row.type === 'impression') entry.impressions += num(row.n);
      if (row.type === 'click') entry.clicks += num(row.n);
      tracked.set(row.adId, entry);
    }

    const totals = await this.websiteTotals(r.from, r.to);
    const status: WebsiteAdsStatus = this.websiteAds.status();
    return {
      range: r,
      provider: status,
      totals,
      units: units
        .map((u) => {
          const impressions = num(u.impressions);
          const earningsCents = num(u.earnings);
          return {
            network: u.network,
            adUnit: u.adUnit,
            pageViews: num(u.pageViews),
            impressions,
            clicks: num(u.clicks),
            earningsCents,
            currency: u.currency,
            rpmCents: impressions ? Math.round((earningsCents / impressions) * 1000) : 0,
          };
        })
        .sort((a, b) => b.earningsCents - a.earningsCents),
      placements: [...tracked.values()].sort((a, b) => b.impressions - a.impressions),
    };
  }

  /* ───────────── first-party ad events ───────────── */

  async eventReport(count: number, now = new Date()) {
    const r = this.range(count, now);
    const rows = await this.events
      .createQueryBuilder('a')
      .select('a.source', 'source')
      .addSelect('a.adId', 'adId')
      .addSelect('a.type', 'type')
      .addSelect('COUNT(*)', 'n')
      .where('a.day >= :from AND a.day <= :to', { from: r.from, to: r.to })
      .groupBy('a.source')
      .addGroupBy('a.adId')
      .addGroupBy('a.type')
      .getRawMany<{ source: string; adId: string; type: AdEventType; n: string }>();

    const byType: Record<string, Record<string, number>> = { website: {}, demo: {} };
    const ads = new Map<string, { source: string; adId: string; total: number; counts: Partial<Record<AdEventType, number>> }>();
    for (const row of rows) {
      const n = num(row.n);
      byType[row.source][row.type] = (byType[row.source][row.type] ?? 0) + n;
      const key = `${row.source}:${row.adId}`;
      const ad = ads.get(key) ?? { source: row.source, adId: row.adId, total: 0, counts: {} };
      ad.total += n;
      ad.counts[row.type] = (ad.counts[row.type] ?? 0) + n;
      ads.set(key, ad);
    }
    return { range: r, byType, topAds: [...ads.values()].sort((a, b) => b.total - a.total).slice(0, 25) };
  }

  /* ───────────── revenue ───────────── */

  async revenueReport(count: number, now = new Date()) {
    const r = this.range(count, now);
    const byStream = await this.revenue
      .createQueryBuilder('e')
      .select('e.stream', 'stream')
      .addSelect('e.currency', 'currency')
      .addSelect('SUM(e.amountCents)', 'amount')
      .addSelect('COUNT(*)', 'entries')
      .where('e.day >= :from AND e.day <= :to', { from: r.from, to: r.to })
      .groupBy('e.stream')
      .addGroupBy('e.currency')
      .getRawMany<{ stream: RevenueStream; currency: string; amount: string; entries: string }>();
    const recent = await this.revenue.find({ order: { occurredAt: 'DESC' }, take: 25 });
    const emails = new Map(
      (recent.some((e) => e.userId)
        ? await this.users.find({ select: { id: true, email: true }, where: { id: In(recent.flatMap((e) => (e.userId ? [e.userId] : []))) } })
        : []
      ).map((u) => [u.id, u.email]),
    );
    const activePaid = await this.subscriptions.count({ where: { status: In([...ENTITLED_STATUSES]) } });
    return {
      range: r,
      totals: await this.moneyIn(r.from, r.to),
      byStream: byStream.map((s) => ({ stream: s.stream, currency: s.currency, amountCents: num(s.amount), entries: num(s.entries) })),
      activePaidSubscriptions: activePaid,
      recent: recent.map((e) => ({
        id: e.id,
        occurredAt: e.occurredAt.toISOString(),
        stream: e.stream,
        amountCents: e.amountCents,
        currency: e.currency,
        description: e.description,
        userEmail: e.userId ? (emails.get(e.userId) ?? null) : null,
        simulated: e.simulated,
        sample: e.reference.startsWith(SAMPLE_REFERENCE_PREFIX),
      })),
    };
  }

  /* ───────────── system ───────────── */

  async system() {
    const analytics = this.config.get('analytics', { infer: true });
    const tables = {
      users: this.users,
      subscriptions: this.subscriptions,
      projects: this.projects,
      campaigns: this.campaigns,
      connectedAccounts: this.accounts,
      adEvents: this.events,
      platformMetrics: this.platformMetrics,
      websiteEarnings: this.websiteEarnings,
      revenueEntries: this.revenue,
    } as const;
    const counts = Object.fromEntries(
      await Promise.all(Object.entries(tables).map(async ([name, repo]) => [name, await (repo as Repository<object>).count()] as const)),
    );
    return {
      environment: this.config.get('nodeEnv', { infer: true }),
      database: this.config.get('db', { infer: true }).type,
      billing: { configured: Boolean(this.config.get('stripe', { infer: true }).secretKey) },
      ai: { provider: this.config.get('ai', { infer: true }).provider },
      platformConnector: { simulated: this.connector.simulated },
      websiteAds: this.websiteAds.status(),
      simulationAllowed: analytics.simulate,
      sampleData: await this.hasSampleData(),
      counts,
      serverTime: new Date().toISOString(),
    };
  }

  /* ───────────── helpers ───────────── */

  private async hasSampleData(): Promise<boolean> {
    const [users, entries] = await Promise.all([
      this.users.createQueryBuilder('u').where('u.email LIKE :d', { d: `%@${SAMPLE_EMAIL_DOMAIN}` }).getCount(),
      this.revenue.createQueryBuilder('e').where('e.reference LIKE :p', { p: `${SAMPLE_REFERENCE_PREFIX}%` }).getCount(),
    ]);
    return users + entries > 0;
  }

  private async sum<T extends object>(query: SelectQueryBuilder<T>, column: string): Promise<number> {
    const row = await query.select(`SUM(${column})`, 'total').getRawOne<{ total: string | null }>();
    return num(row?.total);
  }

  /** Money received between two days, per currency, biggest first. */
  private async moneyIn(from: string, to: string): Promise<MoneyTotal[]> {
    const rows = await this.revenue
      .createQueryBuilder('e')
      .select('e.currency', 'currency')
      .addSelect('SUM(e.amountCents)', 'amount')
      .addSelect('SUM(CASE WHEN e.simulated THEN e.amountCents ELSE 0 END)', 'simulated')
      .where('e.day >= :from AND e.day <= :to', { from, to })
      .groupBy('e.currency')
      .getRawMany<{ currency: string; amount: string; simulated: string }>();
    return rows
      .map((row) => ({ currency: row.currency, amountCents: num(row.amount), simulatedCents: num(row.simulated) }))
      .sort((a, b) => b.amountCents - a.amountCents);
  }

  private async platformTotals(from: string, to: string) {
    const row = await this.platformMetrics
      .createQueryBuilder('m')
      .select('SUM(m.impressions)', 'impressions')
      .addSelect('SUM(m.clicks)', 'clicks')
      .addSelect('SUM(m.conversions)', 'conversions')
      .addSelect('SUM(m.spendCents)', 'spend')
      .addSelect('MAX(CASE WHEN m.simulated THEN 1 ELSE 0 END)', 'simulated')
      .where('m.day >= :from AND m.day <= :to', { from, to })
      .getRawOne<Record<string, string | null>>();
    return {
      impressions: num(row?.impressions),
      clicks: num(row?.clicks),
      conversions: num(row?.conversions),
      spendCents: num(row?.spend),
      simulated: num(row?.simulated) === 1,
    };
  }

  private async websiteTotals(from: string, to: string) {
    const row = await this.websiteEarnings
      .createQueryBuilder('w')
      .select('SUM(w.earningsCents)', 'earnings')
      .addSelect('SUM(w.impressions)', 'impressions')
      .addSelect('SUM(w.clicks)', 'clicks')
      .addSelect('SUM(w.pageViews)', 'pageViews')
      .addSelect('MAX(CASE WHEN w.simulated THEN 1 ELSE 0 END)', 'simulated')
      .where('w.day >= :from AND w.day <= :to', { from, to })
      .getRawOne<Record<string, string | null>>();
    return {
      earningsCents: num(row?.earnings),
      impressions: num(row?.impressions),
      clicks: num(row?.clicks),
      pageViews: num(row?.pageViews),
      simulated: num(row?.simulated) === 1,
    };
  }

  private async eventTotals(from: string, to: string): Promise<Record<AdEventType, number>> {
    const rows = await this.events
      .createQueryBuilder('a')
      .select('a.type', 'type')
      .addSelect('COUNT(*)', 'n')
      .where('a.day >= :from AND a.day <= :to', { from, to })
      .groupBy('a.type')
      .getRawMany<{ type: AdEventType; n: string }>();
    const out = { impression: 0, click: 0 } as Record<AdEventType, number>;
    for (const row of rows) out[row.type] = num(row.n);
    return out;
  }

  /** Rows grouped by their `day` column within the range, plus any extra grouping columns. */
  private byDay<T extends object>(
    repo: Repository<T>,
    alias: string,
    r: Range,
    extraSelect: string[],
    aggregates: string[],
    extraGroup: string[] = [],
  ): Promise<Array<Record<string, string> & { day: string }>> {
    const query = repo.createQueryBuilder(alias).select(`${alias}.day`, 'day');
    for (const expression of [...extraSelect, ...aggregates]) {
      const [sql, as] = expression.split(/ AS /i);
      query.addSelect(sql, as);
    }
    query.where(`${alias}.day >= :from AND ${alias}.day <= :to`, { from: r.from, to: r.to }).groupBy(`${alias}.day`);
    for (const column of extraGroup) query.addGroupBy(column);
    return query.getRawMany();
  }

  private async countPerUser<T extends { userId: string }>(repo: Repository<T>, ids: string[]): Promise<Map<string, number>> {
    const rows = await repo
      .createQueryBuilder('x')
      .select('x.userId', 'userId')
      .addSelect('COUNT(*)', 'n')
      .where('x.userId IN (:...ids)', { ids })
      .groupBy('x.userId')
      .getRawMany<{ userId: string; n: string }>();
    return new Map(rows.map((row) => [row.userId, num(row.n)]));
  }
}

/** The longest range the dashboard can ask for, in days. */
export const MAX_RANGE_DAYS = 365;
