/**
 * What the analytics tables accept. Kept in one file so the ingestion DTO, the services and the
 * admin queries cannot drift apart.
 */

/**
 * Where a first-party event came from.
 * - `website`: a real, labelled ad placement on an Ads Garage page (the AdSense slots).
 * - `demo`: a demo ad in the gallery, sandbox or a lesson. Never paid.
 */
export const AD_EVENT_SOURCES = ['website', 'demo'] as const;
export type AdEventSource = (typeof AD_EVENT_SOURCES)[number];

/**
 * What happened. Covers every ad family in the catalog: views and clicks for banners, quartiles for
 * video, steps and completions for games and carousels, conversions for leads and sales.
 */
export const AD_EVENT_TYPES = [
  'impression',
  'click',
  'play',
  'view_25',
  'view_50',
  'view_75',
  'complete',
  'engagement',
  'step',
  'conversion',
] as const;
export type AdEventType = (typeof AD_EVENT_TYPES)[number];

/** Money Ads Garage itself earns. Ad spend that users pay platforms directly is not revenue. */
export const REVENUE_STREAMS = ['subscription', 'publishing_fee', 'commission', 'website_ads', 'ai_credits', 'other'] as const;
export type RevenueStream = (typeof REVENUE_STREAMS)[number];

/** Website ad networks Ads Garage runs on its own pages. AdSense first. */
export const WEBSITE_AD_NETWORKS = ['adsense'] as const;
export type WebsiteAdNetwork = (typeof WEBSITE_AD_NETWORKS)[number];

/** Sample rows written by `npm run seed:sample` carry these markers so they can be shown and removed. */
export const SAMPLE_EMAIL_DOMAIN = 'sample.adsgarage.test';
export const SAMPLE_REFERENCE_PREFIX = 'sample:';
