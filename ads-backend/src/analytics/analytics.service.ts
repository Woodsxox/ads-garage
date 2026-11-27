import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { dayOf, endOfDay } from '../common/util/days.js';
import type { AppConfig } from '../config/configuration.js';
import { Campaign } from '../integrations/integrations.entities.js';
import { PlatformConnector } from '../integrations/platform-connector.js';
import { AdEvent, PlatformMetricsDaily, WebsiteAdEarningsDaily } from './analytics.entities.js';
import type { AdEventDto } from './dto/analytics.dto.js';
import { RevenueService } from './revenue.service.js';
import { WebsiteAdsProvider } from './website-ads.provider.js';

export interface SyncResult {
  /** False when nothing was imported, with `reason` saying why. */
  imported: boolean;
  reason: string | null;
  simulated: boolean;
  rows: number;
}

/** Writes analytics: first-party events, and results pulled from ad platforms and ad networks. */
@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(
    private readonly config: ConfigService<AppConfig, true>,
    private readonly connector: PlatformConnector,
    private readonly websiteAds: WebsiteAdsProvider,
    private readonly revenue: RevenueService,
    @InjectRepository(AdEvent) private readonly events: Repository<AdEvent>,
    @InjectRepository(Campaign) private readonly campaigns: Repository<Campaign>,
    @InjectRepository(PlatformMetricsDaily) private readonly platformMetrics: Repository<PlatformMetricsDaily>,
    @InjectRepository(WebsiteAdEarningsDaily) private readonly websiteEarnings: Repository<WebsiteAdEarningsDaily>,
  ) {}

  /** Stores a batch of first-party events with the server's time. */
  async ingest(events: readonly AdEventDto[], now = new Date()): Promise<number> {
    const day = dayOf(now);
    await this.events.insert(
      events.map((event) => ({ day, occurredAt: now, source: event.source, adId: event.adId, type: event.type, detail: event.detail ?? null })),
    );
    return events.length;
  }

  /**
   * Pulls each campaign's daily results from its platform for the given days and stores them,
   * replacing earlier numbers for the same day.
   */
  async syncPlatformMetrics(days: readonly string[], now = new Date()): Promise<SyncResult> {
    if (this.connector.simulated && !this.config.get('analytics', { infer: true }).simulate) {
      return { imported: false, reason: 'No real platform connector is configured yet, and simulation is off.', simulated: true, rows: 0 };
    }
    const lastDay = days[days.length - 1];
    const campaigns = await this.campaigns.find({ where: { submittedAt: LessThan(endOfDay(lastDay)) } });

    const rows: Partial<PlatformMetricsDaily>[] = [];
    for (const campaign of campaigns) {
      for (const day of days) {
        const metrics = await this.connector.fetchMetrics(
          {
            id: campaign.id,
            platformId: campaign.platformId,
            externalId: campaign.externalId,
            dailyBudgetCents: campaign.dailyBudgetCents,
            startDate: campaign.startDate,
            endDate: campaign.endDate,
            submittedAt: campaign.submittedAt,
          },
          day,
        );
        if (metrics) rows.push({ day, campaignId: campaign.id, platformId: campaign.platformId, ...metrics, simulated: this.connector.simulated, syncedAt: now });
      }
    }
    for (let i = 0; i < rows.length; i += 200) {
      await this.platformMetrics.upsert(rows.slice(i, i + 200), ['day', 'campaignId']);
    }
    this.logger.log(`Synced ${rows.length} campaign-days from ${campaigns.length} campaigns`);
    return { imported: true, reason: null, simulated: this.connector.simulated, rows: rows.length };
  }

  /** Imports website ad earnings and records each day's total in the revenue ledger. */
  async syncWebsiteEarnings(days: readonly string[], now = new Date()): Promise<SyncResult> {
    const status = this.websiteAds.status();
    if (!status.connected) return { imported: false, reason: status.note, simulated: status.simulated, rows: 0 };

    const units = await this.websiteAds.fetchDays(days);
    const rows = units.map((unit) => ({ ...unit, network: status.network, simulated: status.simulated, syncedAt: now }));
    for (let i = 0; i < rows.length; i += 200) {
      await this.websiteEarnings.upsert(rows.slice(i, i + 200), ['day', 'network', 'adUnit']);
    }

    // One ledger entry per network, day and currency, updated in place when the network revises it.
    const perDay = new Map<string, { day: string; currency: string; cents: number }>();
    for (const unit of units) {
      const key = `${unit.day}:${unit.currency}`;
      const entry = perDay.get(key) ?? { day: unit.day, currency: unit.currency, cents: 0 };
      entry.cents += unit.earningsCents;
      perDay.set(key, entry);
    }
    for (const { day, currency, cents } of perDay.values()) {
      await this.revenue.record({
        occurredAt: new Date(`${day}T12:00:00.000Z`),
        stream: 'website_ads',
        amountCents: cents,
        currency,
        userId: null,
        reference: `${status.simulated ? 'simulated:' : ''}${status.network}:${day}:${currency}`,
        description: `${status.network === 'adsense' ? 'AdSense' : status.network} earnings for ${day}`,
        simulated: status.simulated,
      });
    }
    return { imported: true, reason: null, simulated: status.simulated, rows: rows.length };
  }
}
