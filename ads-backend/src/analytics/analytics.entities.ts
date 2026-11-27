import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { Campaign } from '../integrations/integrations.entities.js';
import type { PlatformId } from '../integrations/platforms.js';
import { User } from '../users/user.entity.js';
import type { AdEventSource, AdEventType, RevenueStream, WebsiteAdNetwork } from './analytics.constants.js';

/**
 * One first-party ad event: a view, click, video quartile, game step and so on. Append-only, so
 * concurrent writes never lose a count. The day is stored as `YYYY-MM-DD` (UTC) for portable grouping.
 */
@Entity('ad_events')
@Index(['day', 'source'])
export class AdEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 10 })
  day: string;

  /** Server time. The client's clock is never trusted. */
  @Column({ type: Date })
  occurredAt: Date;

  @Column({ type: 'varchar', length: 16 })
  source: AdEventSource;

  /** A demo ad id, or a website placement id such as `home-hero-left`. */
  @Column({ type: 'varchar', length: 80 })
  adId: string;

  @Column({ type: 'varchar', length: 16 })
  type: AdEventType;

  /** Extra detail, such as which game step or carousel card. */
  @Column({ type: 'varchar', length: 40, nullable: true })
  detail: string | null;
}

/**
 * A campaign's results for one day, as reported by the ad platform. Each sync replaces the row,
 * because platforms revise recent numbers for a few days.
 */
@Entity('platform_metrics_daily')
@Unique(['day', 'campaignId'])
export class PlatformMetricsDaily {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 10 })
  day: string;

  @Column({ type: 'varchar' }) // No length: on Postgres a foreign key takes the referenced uuid type, which has none.
  campaignId: string;

  @ManyToOne(() => Campaign, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'campaignId' })
  campaign?: Campaign;

  @Column({ type: 'varchar', length: 32 })
  platformId: PlatformId;

  @Column({ type: 'int', default: 0 })
  impressions: number;

  @Column({ type: 'int', default: 0 })
  clicks: number;

  /** Video views, where the platform reports them. */
  @Column({ type: 'int', default: 0 })
  views: number;

  @Column({ type: 'int', default: 0 })
  completions: number;

  @Column({ type: 'int', default: 0 })
  engagements: number;

  @Column({ type: 'int', default: 0 })
  conversions: number;

  /** What the advertiser spent on the platform, in whole cents. Not Ads Garage revenue. */
  @Column({ type: 'int', default: 0 })
  spendCents: number;

  @Column({ type: 'varchar', length: 3, default: 'usd' })
  currency: string;

  /** True when the numbers came from the simulated connector. */
  @Column({ type: 'boolean', default: false })
  simulated: boolean;

  @Column({ type: Date })
  syncedAt: Date;
}

/** Earnings from ads on Ads Garage's own pages, per ad unit per day, as the network reports them. */
@Entity('website_ad_earnings_daily')
@Unique(['day', 'network', 'adUnit'])
export class WebsiteAdEarningsDaily {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 10 })
  day: string;

  @Column({ type: 'varchar', length: 24 })
  network: WebsiteAdNetwork;

  /** The network's ad unit, which maps to a labelled placement on the site. */
  @Column({ type: 'varchar', length: 80 })
  adUnit: string;

  @Column({ type: 'int', default: 0 })
  pageViews: number;

  @Column({ type: 'int', default: 0 })
  impressions: number;

  @Column({ type: 'int', default: 0 })
  clicks: number;

  @Column({ type: 'int', default: 0 })
  earningsCents: number;

  @Column({ type: 'varchar', length: 3, default: 'usd' })
  currency: string;

  @Column({ type: 'boolean', default: false })
  simulated: boolean;

  @Column({ type: Date })
  syncedAt: Date;
}

/**
 * Money Ads Garage received, one row per payment or refund. `reference` is the provider's id for
 * the money movement, so a redelivered webhook or a repeated sync never counts it twice.
 */
@Entity('revenue_entries')
@Index(['day', 'stream'])
export class RevenueEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 10 })
  day: string;

  @Column({ type: Date })
  occurredAt: Date;

  @Column({ type: 'varchar', length: 24 })
  stream: RevenueStream;

  /** Whole cents. Negative for refunds. */
  @Column({ type: 'int' })
  amountCents: number;

  @Column({ type: 'varchar', length: 3 })
  currency: string;

  /** Kept when the account is deleted, so revenue history stays complete. */
  @Column({ type: 'varchar', nullable: true }) // No length: on Postgres a foreign key takes the referenced uuid type, which has none.
  userId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'userId' })
  user?: User | null;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 140 })
  reference: string;

  @Column({ type: 'varchar', length: 200 })
  description: string;

  @Column({ type: 'boolean', default: false })
  simulated: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
