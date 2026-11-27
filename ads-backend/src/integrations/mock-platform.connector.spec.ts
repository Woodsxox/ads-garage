import { describe, expect, it } from 'vitest';
import { MockPlatformConnector } from './mock-platform.connector.js';
import type { CampaignRef } from './platform-connector.js';

const campaign: CampaignRef = {
  id: '6f1d2c1e-0000-4000-8000-000000000001',
  platformId: 'meta',
  externalId: 'mock-1',
  dailyBudgetCents: 5000,
  startDate: '2026-04-10',
  endDate: '2026-04-20',
  submittedAt: new Date('2026-04-09T15:00:00Z'),
};

describe('MockPlatformConnector.fetchMetrics', () => {
  const connector = new MockPlatformConnector();

  it('returns the same numbers for the same campaign and day', async () => {
    expect(await connector.fetchMetrics(campaign, '2026-04-12')).toEqual(await connector.fetchMetrics(campaign, '2026-04-12'));
  });

  it('never spends more than the daily budget and keeps the funnel in order', async () => {
    for (const day of ['2026-04-10', '2026-04-14', '2026-04-20']) {
      const m = (await connector.fetchMetrics(campaign, day))!;
      expect(m.spendCents).toBeLessThanOrEqual(campaign.dailyBudgetCents);
      expect(m.spendCents).toBeGreaterThan(0);
      expect(m.clicks).toBeLessThan(m.impressions);
      expect(m.conversions).toBeLessThanOrEqual(m.clicks);
      expect(m.completions).toBeLessThanOrEqual(m.views);
      expect(m.currency).toBe('usd');
    }
  });

  it('reports nothing outside the campaign dates or before it was submitted', async () => {
    expect(await connector.fetchMetrics(campaign, '2026-04-09')).toBeNull();
    expect(await connector.fetchMetrics(campaign, '2026-04-21')).toBeNull();
    expect(await connector.fetchMetrics({ ...campaign, submittedAt: new Date('2026-04-15T00:00:00Z') }, '2026-04-12')).toBeNull();
  });
});
