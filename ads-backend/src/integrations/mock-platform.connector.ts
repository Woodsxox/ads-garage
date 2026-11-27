import { randomUUID } from 'node:crypto';
import { dayOf } from '../common/util/days.js';
import { seeded } from '../common/util/seeded.js';
import {
  type CampaignRef,
  type CampaignStatus,
  type CampaignSubmission,
  type ConnectedAccountInfo,
  type DailyCampaignMetrics,
  PlatformConnector,
} from './platform-connector.js';
import type { PlatformId } from './platforms.js';

const DEMO_ACCOUNTS: Record<PlatformId, ConnectedAccountInfo> = {
  'google-ads': { accountId: '482-190-7731', accountName: 'Garage Demo Advertiser' },
  youtube: { accountId: 'UC-demo-0412', accountName: 'Garage Demo Channel' },
  tiktok: { accountId: '7312-0099-41', accountName: 'Garage Demo Business' },
  meta: { accountId: 'act_1048829105', accountName: 'Garage Demo Ad Account' },
};

/** Simulated review timeline, matching the web app's demo: in review, then approved, then running. */
export const REVIEW_MS = 8_000;
export const APPROVED_MS = 16_000;

/** Rough cost per 1,000 views and click rate per platform, only to make simulated numbers believable. */
const SIMULATED_RATES: Record<PlatformId, { cpmCents: number; ctr: number; videoShare: number }> = {
  'google-ads': { cpmCents: 450, ctr: 0.009, videoShare: 0 },
  youtube: { cpmCents: 900, ctr: 0.004, videoShare: 0.55 },
  tiktok: { cpmCents: 650, ctr: 0.011, videoShare: 0.7 },
  meta: { cpmCents: 800, ctr: 0.013, videoShare: 0.2 },
};

/** Pretends to be every platform. No network, no real account, nothing is ever published. */
export class MockPlatformConnector extends PlatformConnector {
  readonly simulated = true;

  async connect(_userId: string, platformId: PlatformId): Promise<ConnectedAccountInfo> {
    return DEMO_ACCOUNTS[platformId];
  }

  async submitCampaign(_input: CampaignSubmission): Promise<{ externalId: string }> {
    return { externalId: `mock-${randomUUID().slice(0, 8)}` };
  }

  statusOf(campaign: { submittedAt: Date; status: CampaignStatus }, now: Date): CampaignStatus {
    const elapsed = now.getTime() - campaign.submittedAt.getTime();
    if (elapsed < REVIEW_MS) return 'in_review';
    if (elapsed < APPROVED_MS) return 'approved';
    return 'running';
  }

  /** Invented but stable numbers: the same campaign and day always give the same result. */
  async fetchMetrics(campaign: CampaignRef, day: string): Promise<DailyCampaignMetrics | null> {
    if (day < campaign.startDate || day > campaign.endDate || day < dayOf(campaign.submittedAt)) return null;
    const r = seeded(`${campaign.id}:${day}`);
    const rates = SIMULATED_RATES[campaign.platformId];
    const spendCents = Math.round(campaign.dailyBudgetCents * (0.62 + r * 0.38));
    const impressions = Math.round((spendCents / rates.cpmCents) * 1000);
    const clicks = Math.round(impressions * rates.ctr * (0.75 + r * 0.5));
    const views = Math.round(impressions * rates.videoShare);
    return {
      impressions,
      clicks,
      views,
      completions: Math.round(views * (0.28 + r * 0.2)),
      engagements: Math.round(clicks * (1.4 + r)),
      conversions: Math.round(clicks * (0.02 + r * 0.04)),
      spendCents,
      currency: 'usd',
    };
  }
}
