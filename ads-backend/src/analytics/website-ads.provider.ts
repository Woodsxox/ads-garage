import { seeded } from '../common/util/seeded.js';
import type { WebsiteAdNetwork } from './analytics.constants.js';

export interface WebsiteAdsStatus {
  network: WebsiteAdNetwork;
  /** True when the provider can report earnings (credentials present, or the simulation). */
  connected: boolean;
  simulated: boolean;
  accountId: string | null;
  /** Plain-language next step, shown on the admin dashboard. */
  note: string;
}

export interface WebsiteAdUnitDay {
  day: string;
  adUnit: string;
  pageViews: number;
  impressions: number;
  clicks: number;
  earningsCents: number;
  currency: string;
}

/**
 * Earnings from ads on Ads Garage's own pages. The real implementation is the AdSense Management
 * API, which needs OAuth consent from the AdSense account owner. Until then the dashboard uses the
 * simulation (outside production) or reports that nothing is connected.
 */
export abstract class WebsiteAdsProvider {
  abstract status(): WebsiteAdsStatus;
  /** Daily earnings per ad unit for the given days. */
  abstract fetchDays(days: readonly string[]): Promise<WebsiteAdUnitDay[]>;
}

/** The labelled placements the web app renders (`components/ads/SponsoredSlot`). */
export const WEBSITE_AD_UNITS = ['home-column-left', 'home-column-right', 'home-banner', 'gallery-grid', 'guide-article', 'blog-article'] as const;

/** Believable but invented numbers. Every row it produces is stored with `simulated: true`. */
export class SimulatedWebsiteAdsProvider extends WebsiteAdsProvider {
  status(): WebsiteAdsStatus {
    return {
      network: 'adsense',
      connected: true,
      simulated: true,
      accountId: null,
      note: 'Simulated earnings. Connect the AdSense Management API to see real numbers.',
    };
  }

  async fetchDays(days: readonly string[]): Promise<WebsiteAdUnitDay[]> {
    const rows: WebsiteAdUnitDay[] = [];
    for (const day of days) {
      const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
      const weekend = weekday === 0 || weekday === 6 ? 0.78 : 1;
      WEBSITE_AD_UNITS.forEach((adUnit, i) => {
        const r = seeded(`${day}:${adUnit}`);
        const pageViews = Math.round((420 - i * 45) * weekend * (0.8 + r * 0.45));
        const impressions = Math.round(pageViews * (0.92 + r * 0.06));
        const clicks = Math.round(impressions * (0.004 + r * 0.008));
        // An RPM of a few dollars, inside the ranges the publisher guide quotes.
        const earningsCents = Math.round((impressions / 1000) * (300 + r * 700));
        rows.push({ day, adUnit, pageViews, impressions, clicks, earningsCents, currency: 'usd' });
      });
    }
    return rows;
  }
}

/** Production without AdSense credentials: honest about it, and reports nothing. */
export class UnconnectedWebsiteAdsProvider extends WebsiteAdsProvider {
  constructor(private readonly accountId: string | null) {
    super();
  }

  status(): WebsiteAdsStatus {
    return {
      network: 'adsense',
      connected: false,
      simulated: false,
      accountId: this.accountId,
      note: 'Not connected. Authorise the AdSense Management API to import earnings.',
    };
  }

  async fetchDays(): Promise<WebsiteAdUnitDay[]> {
    return [];
  }
}
