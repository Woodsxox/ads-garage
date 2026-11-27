export const PARTNER_CATEGORIES = ['digital', 'mobile', 'billboard_marketplace', 'billboard_owner', 'tv', 'cinema_audio'] as const;
export type PartnerCategory = (typeof PARTNER_CATEGORIES)[number];

export const PARTNER_REGIONS = [
  'global',
  'us',
  'uk',
  'nordics',
  'europe',
  'africa',
  'china',
  'asia_pacific',
  'middle_east',
  'americas',
  'russia',
] as const;
export type PartnerRegion = (typeof PARTNER_REGIONS)[number];

/**
 * How Ads Garage can reach the company: a public API, a published partner program, through an
 * exchange, a sales contract, a licensed local agency, or on hold pending legal advice.
 */
export const PARTNER_ROUTES = ['api', 'partner', 'exchange', 'sales', 'agency', 'blocked'] as const;
export type PartnerRoute = (typeof PARTNER_ROUTES)[number];

/** Where onboarding stands. `live` means Ads Garage can publish through them today. */
export const PARTNER_STATUSES = [
  'not_started',
  'researching',
  'applied',
  'in_review',
  'approved',
  'live',
  'paused',
  'rejected',
  'on_hold',
] as const;
export type PartnerStatus = (typeof PARTNER_STATUSES)[number];

export interface PartnerCatalogEntry {
  slug: string;
  name: string;
  category: PartnerCategory;
  region: PartnerRegion;
  /** Comma-separated, for example `Nigeria` or `Mexico, Peru, Chile`. */
  countries: string;
  route: PartnerRoute;
  /** Came up in the November 2026 research. False means it must be confirmed first. */
  verified: boolean;
  note: string;
}
