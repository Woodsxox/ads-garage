/**
 * Response shapes of the admin API (`ads-backend/src/admin`). Kept by hand in step with
 * `admin-analytics.service.ts`, `partners.service.ts` and `analytics.service.ts`.
 */

export type PlanId = "starter" | "pro" | "ultra";
export type PlatformId = "google-ads" | "youtube" | "tiktok" | "meta";

export interface Trend {
  current: number;
  previous: number;
  changePct: number | null;
}

export interface MoneyTotal {
  currency: string;
  amountCents: number;
  simulatedCents: number;
}

export interface Range {
  days: string[];
  from: string;
  to: string;
  previous: { from: string; to: string };
}

export type PartnerStatus = "not_started" | "researching" | "applied" | "in_review" | "approved" | "live" | "paused" | "rejected" | "on_hold";
export type PartnerCategory = "digital" | "mobile" | "billboard_marketplace" | "billboard_owner" | "tv" | "cinema_audio";
export type PartnerRegion = "global" | "us" | "uk" | "nordics" | "europe" | "africa" | "china" | "asia_pacific" | "middle_east" | "americas" | "russia";
export type PartnerRoute = "api" | "partner" | "exchange" | "sales" | "agency" | "blocked";

export interface PartnerSummary {
  total: number;
  verified: number;
  byStatus: Record<PartnerStatus, number>;
  byCategory: { category: PartnerCategory; total: number; live: number; inProgress: number }[];
}

export interface Overview {
  range: Range;
  users: { total: number; new: Trend; plans: Record<PlanId, number> };
  revenue: { currency: string; total: Trend; byCurrency: MoneyTotal[] };
  designs: { total: number; new: Trend };
  campaigns: { total: number; new: Trend; connectedAccounts: Partial<Record<PlatformId, number>> };
  ai: { credits: Trend };
  learning: { lessonsCompleted: Trend };
  platforms: { impressions: Trend; clicks: Trend; conversions: Trend; spendCents: Trend; simulated: boolean };
  website: { earningsCents: Trend; impressions: Trend; clicks: Trend; simulated: boolean };
  adEvents: { impressions: Trend; clicks: Trend };
  partners: PartnerSummary;
  sampleData: boolean;
}

export interface Series {
  days: string[];
  signups: number[];
  designs: number[];
  aiCredits: number[];
  revenueCents: Record<string, number[]>;
  platform: { impressions: number[]; clicks: number[]; conversions: number[]; spendCents: number[] };
  website: { earningsCents: number[]; impressions: number[]; clicks: number[] };
  events: { website: { impressions: number[]; clicks: number[] }; demo: { impressions: number[]; clicks: number[]; engagements: number[] } };
}

export interface AdminUserRow {
  id: string;
  email: string;
  displayName: string | null;
  role: "user" | "admin";
  plan: PlanId;
  /** `paid` through the billing provider, `manual` when an admin set it, null on Starter. */
  planSource: "paid" | "manual" | null;
  subscriptionStatus: string | null;
  createdAt: string;
  designs: number;
  campaigns: number;
  aiCreditsThisMonth: number;
  sample: boolean;
}

export interface UserPage {
  items: AdminUserRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CampaignRow {
  id: string;
  name: string;
  platformId: PlatformId;
  status: "draft" | "in_review" | "approved" | "running" | "paused";
  userEmail: string | null;
  designName: string;
  objective: string;
  dailyBudgetCents: number;
  startDate: string;
  endDate: string;
  submittedAt: string;
  simulated: boolean;
  impressions: number;
  clicks: number;
  views: number;
  conversions: number;
  spendCents: number;
  ctr: number;
}

export interface CampaignReport {
  range: Range;
  connectorSimulated: boolean;
  byPlatform: { platformId: PlatformId; campaigns: number; impressions: number; clicks: number; conversions: number; spendCents: number }[];
  items: CampaignRow[];
}

export interface WebsiteAdsStatus {
  network: "adsense";
  connected: boolean;
  simulated: boolean;
  accountId: string | null;
  note: string;
}

export interface WebsiteReport {
  range: Range;
  provider: WebsiteAdsStatus;
  totals: { earningsCents: number; impressions: number; clicks: number; pageViews: number; simulated: boolean };
  units: { network: string; adUnit: string; pageViews: number; impressions: number; clicks: number; earningsCents: number; currency: string; rpmCents: number }[];
  placements: { placement: string; impressions: number; clicks: number }[];
}

export type AdEventType = "impression" | "click" | "play" | "view_25" | "view_50" | "view_75" | "complete" | "engagement" | "step" | "conversion";

export interface EventReport {
  range: Range;
  byType: { website: Partial<Record<AdEventType, number>>; demo: Partial<Record<AdEventType, number>> };
  topAds: { source: "website" | "demo"; adId: string; total: number; counts: Partial<Record<AdEventType, number>> }[];
}

export type RevenueStream = "subscription" | "publishing_fee" | "commission" | "website_ads" | "ai_credits" | "other";

export interface RevenueReport {
  range: Range;
  totals: MoneyTotal[];
  byStream: { stream: RevenueStream; currency: string; amountCents: number; entries: number }[];
  activePaidSubscriptions: number;
  recent: {
    id: string;
    occurredAt: string;
    stream: RevenueStream;
    amountCents: number;
    currency: string;
    description: string;
    userEmail: string | null;
    simulated: boolean;
    sample: boolean;
  }[];
}

export interface Partner {
  id: string;
  slug: string;
  name: string;
  category: PartnerCategory;
  region: PartnerRegion;
  countries: string[];
  route: PartnerRoute;
  verified: boolean;
  note: string;
  status: PartnerStatus;
  accessLevel: string | null;
  contactName: string | null;
  contactEmail: string | null;
  nextStep: string | null;
  adminNotes: string | null;
  statusChangedAt: string | null;
  updatedAt: string;
}

export type PartnerUpdate = Partial<Pick<Partner, "status" | "accessLevel" | "contactName" | "contactEmail" | "nextStep" | "adminNotes">>;

export interface SyncResult {
  imported: boolean;
  reason: string | null;
  simulated: boolean;
  rows: number;
}

export interface SystemReport {
  environment: string;
  database: string;
  billing: { configured: boolean };
  ai: { provider: string };
  platformConnector: { simulated: boolean };
  websiteAds: WebsiteAdsStatus;
  simulationAllowed: boolean;
  sampleData: boolean;
  counts: Record<string, number>;
  serverTime: string;
}

export interface AdminUser {
  id: string;
  email: string;
  displayName: string | null;
  role: "user" | "admin";
}
