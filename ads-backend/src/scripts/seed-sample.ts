/**
 * Fills a local database with believable sample data so the admin dashboard has something to show:
 *   npm run seed:sample            (adds 90 days of sample data)
 *   npm run seed:sample -- --clear (removes it again)
 *
 * Refused in production. Everything it writes is marked: sample users use the
 * `@sample.adsgarage.test` domain, sample money uses `sample:` references, and sample rows are
 * flagged simulated. The dashboard shows a banner while any of it is present.
 */
import { randomBytes } from 'node:crypto';
import { In, Like, type DataSource } from 'typeorm';
import { AiUsage } from '../ai/ai-usage.entity.js';
import { SAMPLE_EMAIL_DOMAIN, SAMPLE_REFERENCE_PREFIX, type AdEventType } from '../analytics/analytics.constants.js';
import { AdEvent, PlatformMetricsDaily, RevenueEntry, WebsiteAdEarningsDaily } from '../analytics/analytics.entities.js';
import { SimulatedWebsiteAdsProvider, WEBSITE_AD_UNITS } from '../analytics/website-ads.provider.js';
import { dayOf, lastDays, startOfDay } from '../common/util/days.js';
import { hashPassword } from '../common/util/password.js';
import { seeded } from '../common/util/seeded.js';
import { Campaign, ConnectedAccount } from '../integrations/integrations.entities.js';
import { MockPlatformConnector } from '../integrations/mock-platform.connector.js';
import { PLATFORM_IDS, type PlatformId } from '../integrations/platforms.js';
import { LessonProgress } from '../learning/learning.entities.js';
import { LESSONS } from '../learning/lesson-catalog.js';
import type { PlanId } from '../plans/plan-catalog.js';
import { Subscription } from '../plans/subscription.entity.js';
import { Project } from '../projects/project.entity.js';
import { User } from '../users/user.entity.js';
import { openDataSource, run } from './cli.js';

const DAYS = 90;
const USERS = 140;
/** Sample monthly prices. The real prices are not decided yet. */
const SAMPLE_PRICE_CENTS: Record<Exclude<PlanId, 'starter'>, number> = { pro: 2400, ultra: 7900 };
const PUBLISHING_FEE_CENTS = 300;
const SAMPLE_EVENT_DETAIL = 'sample';

const FIRST = ['ada', 'tunde', 'chioma', 'liam', 'sofia', 'kwame', 'ingrid', 'mei', 'omar', 'zara', 'noah', 'amara', 'lars', 'yuki', 'emeka', 'priya'];
const LAST = ['okafor', 'hansen', 'silva', 'mensah', 'chen', 'adeyemi', 'novak', 'khan', 'berg', 'santos', 'eze', 'larsen'];
const DEMO_ADS = ['northwind-spring-sale', 'amberline-leaderboard', 'bay12-brew-story', 'northwind-hover-cta', 'tire-spin', 'bolt-tap', 'style-quiz', 'northwind-tool-carousel', 'bay12-in-feed'];
const FORMATS = [
  { formatId: '300x250', width: 300, height: 250 },
  { formatId: '728x90', width: 728, height: 90 },
  { formatId: '1080x1080', width: 1080, height: 1080 },
  { formatId: '1200x628', width: 1200, height: 628 },
];

/** A deterministic random number for a key, so reruns produce the same sample. */
const rnd = (key: string) => seeded(key);
const pick = <T>(list: readonly T[], key: string): T => list[Math.floor(rnd(key) * list.length)];
const atDay = (day: string, key: string) => new Date(startOfDay(day).getTime() + Math.floor(rnd(key) * 20 * 3600 * 1000) + 3 * 3600 * 1000);

async function insertInChunks<T extends object>(ds: DataSource, entity: new () => T, rows: Partial<T>[]): Promise<void> {
  for (let i = 0; i < rows.length; i += 400) {
    await ds.createQueryBuilder().insert().into(entity).values(rows.slice(i, i + 400) as never).execute();
  }
}

async function clear(ds: DataSource): Promise<void> {
  const sampleUsers = await ds.getRepository(User).find({ select: { id: true }, where: { email: Like(`%@${SAMPLE_EMAIL_DOMAIN}`) } });
  const ids = sampleUsers.map((u) => u.id);
  // Deleting the users cascades to their subscriptions, designs, campaigns, results, AI usage and lessons.
  for (let i = 0; i < ids.length; i += 200) await ds.getRepository(User).delete({ id: In(ids.slice(i, i + 200)) });
  const revenue = await ds.getRepository(RevenueEntry).delete({ reference: Like(`${SAMPLE_REFERENCE_PREFIX}%`) });
  const simulatedRevenue = await ds.getRepository(RevenueEntry).delete({ reference: Like('simulated:%') });
  const events = await ds.getRepository(AdEvent).delete({ detail: SAMPLE_EVENT_DETAIL });
  const earnings = await ds.getRepository(WebsiteAdEarningsDaily).delete({ simulated: true });
  console.log(`Removed ${ids.length} sample users, ${(revenue.affected ?? 0) + (simulatedRevenue.affected ?? 0)} revenue entries, ${events.affected ?? 0} events, ${earnings.affected ?? 0} simulated earning rows.`);
}

async function seed(ds: DataSource): Promise<void> {
  if (await ds.getRepository(User).existsBy({ email: Like(`%@${SAMPLE_EMAIL_DOMAIN}`) })) {
    throw new Error('Sample data is already present. Run `npm run seed:sample -- --clear` first.');
  }
  const now = new Date();
  const days = lastDays(DAYS, now);
  // One real hash of a random password nobody knows, so sample accounts cannot be signed into.
  const passwordHash = await hashPassword(randomBytes(24).toString('base64url'));

  // Users: sign-ups grow over the period, a little lower at weekends.
  const users: User[] = [];
  for (let n = 0; n < USERS; n++) {
    const position = Math.pow(rnd(`u${n}:when`), 0.7); // Skewed towards recent days.
    const day = days[Math.min(days.length - 1, Math.floor(position * days.length))];
    const first = pick(FIRST, `u${n}:f`);
    const last = pick(LAST, `u${n}:l`);
    users.push(
      ds.getRepository(User).create({
        email: `${first}.${last}${n}@${SAMPLE_EMAIL_DOMAIN}`,
        passwordHash,
        displayName: `${first[0].toUpperCase()}${first.slice(1)} ${last[0].toUpperCase()}${last.slice(1)}`,
        role: 'user',
        createdAt: atDay(day, `u${n}:t`),
      }),
    );
  }
  await ds.getRepository(User).save(users, { chunk: 100 });
  // createdAt is set by the database on insert; put the sample dates back.
  for (const user of users) await ds.getRepository(User).update({ id: user.id }, { createdAt: user.createdAt });

  const subscriptions: Partial<Subscription>[] = [];
  const revenue: Partial<RevenueEntry>[] = [];
  const projects: Partial<Project>[] = [];
  const accounts: Partial<ConnectedAccount>[] = [];
  const campaigns: Campaign[] = [];
  const ai: Partial<AiUsage>[] = [];
  const lessons: Partial<LessonProgress>[] = [];

  users.forEach((user, n) => {
    const joined = dayOf(user.createdAt);
    const r = rnd(`u${n}:plan`);
    const plan: PlanId = r < 0.05 ? 'ultra' : r < 0.24 ? 'pro' : 'starter';

    if (plan !== 'starter') {
      const canceled = rnd(`u${n}:churn`) < 0.12;
      subscriptions.push({
        userId: user.id,
        planId: plan,
        status: canceled ? 'canceled' : 'active',
        providerCustomerId: `cus_sample_${n}`,
        providerSubscriptionId: `sub_sample_${n}`,
        currentPeriodEnd: new Date(now.getTime() + 20 * 24 * 3600 * 1000),
        cancelAtPeriodEnd: false,
        lastEventAt: user.createdAt,
      });
      // A payment on the day they upgraded, then every 30 days while active.
      const startIndex = days.indexOf(joined);
      for (let i = Math.max(0, startIndex); i < days.length; i += 30) {
        if (canceled && i > startIndex) break;
        revenue.push({
          day: days[i],
          occurredAt: atDay(days[i], `u${n}:pay${i}`),
          stream: 'subscription',
          amountCents: SAMPLE_PRICE_CENTS[plan],
          currency: 'usd',
          userId: user.id,
          reference: `${SAMPLE_REFERENCE_PREFIX}invoice:${n}:${i}`,
          description: `${plan === 'pro' ? 'Pro' : 'Ultra'} subscription payment (sample)`,
          simulated: true,
        });
      }

      const platforms = PLATFORM_IDS.filter((_, i) => rnd(`u${n}:acct${i}`) < 0.45);
      for (const platformId of platforms.length ? platforms : (['google-ads'] as PlatformId[])) {
        accounts.push({ userId: user.id, platformId, accountName: `Sample ${platformId} account`, accountId: `sample-${n}-${platformId}`, simulated: true, connectedAt: user.createdAt });
      }
    }

    const designCount = 1 + Math.floor(rnd(`u${n}:designs`) * (plan === 'starter' ? 4 : 9));
    for (let d = 0; d < designCount; d++) {
      const offset = Math.floor(rnd(`u${n}:d${d}`) * Math.max(1, days.length - days.indexOf(joined)));
      const day = days[Math.min(days.length - 1, Math.max(0, days.indexOf(joined)) + offset)];
      const format = pick(FORMATS, `u${n}:fmt${d}`);
      projects.push({
        userId: user.id,
        name: `Sample design ${d + 1}`,
        ...format,
        status: rnd(`u${n}:st${d}`) < 0.6 ? 'ready' : 'draft',
        templateId: null,
        content: { background: { kind: 'solid', from: '#1C1E22', to: '#1C1E22', angle: 0 }, elements: [] },
        createdAt: atDay(day, `u${n}:dt${d}`),
      });
    }

    for (let a = 0; a < 1 + Math.floor(rnd(`u${n}:ai`) * 12); a++) {
      const day = days[Math.min(days.length - 1, Math.max(0, days.indexOf(joined)) + Math.floor(rnd(`u${n}:ai${a}`) * 30))];
      ai.push({ userId: user.id, period: day.slice(0, 7), credits: 1 + Math.floor(rnd(`u${n}:aic${a}`) * 4), modelId: 'garage-draft', kind: 'copy', createdAt: atDay(day, `u${n}:ait${a}`) });
    }

    LESSONS.forEach((lesson, l) => {
      if (rnd(`u${n}:lesson${l}`) > 0.55) return;
      const done = rnd(`u${n}:done${l}`) < 0.7;
      const day = days[Math.min(days.length - 1, Math.max(0, days.indexOf(joined)) + Math.floor(rnd(`u${n}:ld${l}`) * 20))];
      lessons.push({
        userId: user.id,
        lessonSlug: lesson.slug,
        furthestStep: done ? lesson.steps - 1 : Math.floor(lesson.steps / 2),
        bestScore: done ? 70 + Math.floor(rnd(`u${n}:score${l}`) * 31) : null,
        attempts: 1 + Math.floor(rnd(`u${n}:att${l}`) * 3),
        completed: done,
        completedAt: done ? atDay(day, `u${n}:lt${l}`) : null,
      });
    });
  });

  await insertInChunks(ds, Subscription, subscriptions);
  await insertInChunks(ds, Project, projects);
  await insertInChunks(ds, ConnectedAccount, accounts);
  await insertInChunks(ds, AiUsage, ai);
  await insertInChunks(ds, LessonProgress, lessons);

  // Campaigns for users with connected accounts, published from Ads Garage.
  const projectsByUser = new Map<string, Project[]>();
  for (const p of await ds.getRepository(Project).find({ select: { id: true, userId: true, name: true }, where: { userId: In(users.map((u) => u.id)) } })) {
    projectsByUser.set(p.userId, [...(projectsByUser.get(p.userId) ?? []), p]);
  }
  accounts.forEach((account, i) => {
    const owned = projectsByUser.get(account.userId!) ?? [];
    if (!owned.length) return;
    for (let c = 0; c < 1 + Math.floor(rnd(`a${i}:count`) * 2); c++) {
      const joinedIndex = Math.max(0, days.indexOf(dayOf(account.connectedAt!)));
      const startIndex = Math.min(days.length - 1, joinedIndex + Math.floor(rnd(`a${i}:c${c}:start`) * 25));
      const project = pick(owned, `a${i}:c${c}:p`);
      const submittedAt = atDay(days[startIndex], `a${i}:c${c}:t`);
      campaigns.push(
        ds.getRepository(Campaign).create({
          userId: account.userId!,
          projectId: project.id,
          designName: project.name,
          platformId: account.platformId!,
          name: pick(['Spring sale', 'New arrivals', 'Weekend offer', 'Brand launch', 'Holiday push', 'Free trial'], `a${i}:c${c}:n`),
          objective: pick(['traffic', 'awareness', 'conversions'] as const, `a${i}:c${c}:o`),
          dailyBudgetCents: (5 + Math.floor(rnd(`a${i}:c${c}:b`) * 60)) * 100,
          startDate: days[startIndex],
          endDate: days[Math.min(days.length - 1, startIndex + 14 + Math.floor(rnd(`a${i}:c${c}:len`) * 40))],
          audience: 'Sample audience',
          status: 'in_review',
          externalId: `sample-${i}-${c}`,
          simulated: true,
          submittedAt,
        }),
      );
    }
  });
  await ds.getRepository(Campaign).save(campaigns, { chunk: 100 });
  campaigns.forEach((campaign, i) =>
    revenue.push({
      day: dayOf(campaign.submittedAt),
      occurredAt: campaign.submittedAt,
      stream: 'publishing_fee',
      amountCents: PUBLISHING_FEE_CENTS,
      currency: 'usd',
      userId: campaign.userId,
      reference: `${SAMPLE_REFERENCE_PREFIX}publish:${i}`,
      description: 'Publishing fee (sample)',
      simulated: true,
    }),
  );

  // A few Ultra billboard bookings, earning a 20% commission.
  users.forEach((user, n) => {
    if (rnd(`u${n}:booking`) > 0.06) return;
    const day = days[Math.min(days.length - 1, Math.max(0, days.indexOf(dayOf(user.createdAt))) + 5)];
    const mediaCents = (8 + Math.floor(rnd(`u${n}:media`) * 40)) * 10000;
    revenue.push({
      day,
      occurredAt: atDay(day, `u${n}:bk`),
      stream: 'commission',
      amountCents: Math.round(mediaCents * 0.2),
      currency: 'usd',
      userId: user.id,
      reference: `${SAMPLE_REFERENCE_PREFIX}booking:${n}`,
      description: 'Billboard booking commission, 20% (sample)',
      simulated: true,
    });
  });

  // Platform results for every sample campaign, from the same simulation the sync uses.
  const connector = new MockPlatformConnector();
  const metrics: Partial<PlatformMetricsDaily>[] = [];
  for (const campaign of campaigns) {
    for (const day of days) {
      const result = await connector.fetchMetrics(campaign, day);
      if (result) metrics.push({ day, campaignId: campaign.id, platformId: campaign.platformId, ...result, simulated: true, syncedAt: now });
    }
  }
  await insertInChunks(ds, PlatformMetricsDaily, metrics);

  // Website ad earnings, and their daily totals in the revenue ledger.
  const website = await new SimulatedWebsiteAdsProvider().fetchDays(days);
  await insertInChunks(
    ds,
    WebsiteAdEarningsDaily,
    website.map((row) => ({ ...row, network: 'adsense' as const, simulated: true, syncedAt: now })),
  );
  for (const day of days) {
    const cents = website.filter((row) => row.day === day).reduce((sum, row) => sum + row.earningsCents, 0);
    revenue.push({
      day,
      occurredAt: new Date(`${day}T12:00:00.000Z`),
      stream: 'website_ads',
      amountCents: cents,
      currency: 'usd',
      userId: null,
      // The same reference the website-ads sync uses, so a later sync updates this row instead of adding another.
      reference: `simulated:adsense:${day}:usd`,
      description: `AdSense earnings for ${day} (sample)`,
      simulated: true,
    });
  }
  await insertInChunks(ds, RevenueEntry, revenue);

  // First-party events: website placements and demo ads.
  const events: Partial<AdEvent>[] = [];
  const add = (day: string, source: 'website' | 'demo', adId: string, type: AdEventType, count: number) => {
    for (let k = 0; k < count; k++) events.push({ day, occurredAt: atDay(day, `${adId}:${type}:${day}:${k}`), source, adId, type, detail: SAMPLE_EVENT_DETAIL });
  };
  days.forEach((day, i) => {
    const growth = 0.55 + (i / days.length) * 0.6;
    for (const unit of WEBSITE_AD_UNITS) {
      const views = Math.round((18 + rnd(`${day}:${unit}`) * 30) * growth);
      add(day, 'website', unit, 'impression', views);
      add(day, 'website', unit, 'click', Math.round(views * (0.008 + rnd(`${day}:${unit}:c`) * 0.02)));
    }
    for (const ad of DEMO_ADS) {
      const opens = Math.round((4 + rnd(`${day}:${ad}`) * 12) * growth);
      add(day, 'demo', ad, 'impression', opens);
      add(day, 'demo', ad, 'click', Math.round(opens * (0.1 + rnd(`${day}:${ad}:c`) * 0.2)));
      if (ad.includes('story') || ad === 'bay12-brew-story') add(day, 'demo', ad, 'complete', Math.round(opens * 0.4));
      if (['tire-spin', 'bolt-tap', 'style-quiz'].includes(ad)) {
        add(day, 'demo', ad, 'step', Math.round(opens * 0.8));
        add(day, 'demo', ad, 'complete', Math.round(opens * 0.45));
      }
    }
  });
  await insertInChunks(ds, AdEvent, events);

  console.log(
    `Added ${users.length} sample users, ${subscriptions.length} subscriptions, ${projects.length} designs, ${campaigns.length} campaigns, ` +
      `${metrics.length} campaign-days, ${revenue.length} revenue entries and ${events.length} ad events over ${DAYS} days.`,
  );
}

run(async () => {
  const { ds, config } = await openDataSource();
  try {
    if (config.nodeEnv === 'production') throw new Error('Sample data is for local development. Refusing to run in production.');
    if (process.argv.includes('--clear')) await clear(ds);
    else await seed(ds);
  } finally {
    await ds.destroy();
  }
});
