/** Number and date formatting for the admin dashboard. One place, so every card reads the same way. */

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat("en-US");

/** 1,284 under ten thousand, then 12.9K, 4.2M. */
export function formatCount(value: number): string {
  return Math.abs(value) < 10_000 ? whole.format(Math.round(value)) : compact.format(value);
}

/** For chart axes: whole currency units only, so ticks read $0, $200, $400. */
export function formatMoneyAxis(cents: number, currency = "usd"): string {
  const amount = cents / 100;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    notation: Math.abs(amount) >= 10_000 ? "compact" : "standard",
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Whole cents to money: $1,284 or $12.9K. Small amounts keep their cents. */
export function formatMoney(cents: number, currency = "usd", { exact = false }: { exact?: boolean } = {}): string {
  const amount = cents / 100;
  const code = currency.toUpperCase();
  if (!exact && Math.abs(amount) >= 10_000) {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code, notation: "compact", maximumFractionDigits: 1 }).format(amount);
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: code,
    minimumFractionDigits: Math.abs(amount) < 100 || exact ? 2 : 0,
    maximumFractionDigits: Math.abs(amount) < 100 || exact ? 2 : 0,
  }).format(amount);
}

export function formatPercent(ratio: number, digits = 1): string {
  return `${(ratio * 100).toFixed(digits)}%`;
}

/** `2026-11-14` to `14 Nov`. */
export function formatDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Turns `in_review` or `billboard_owner` into `In review`, `Billboard owner`. */
export function humanize(value: string): string {
  const text = value.replace(/[_-]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const PLATFORM_NAMES: Record<string, string> = {
  "google-ads": "Google Ads",
  youtube: "YouTube",
  tiktok: "TikTok",
  meta: "Meta",
};

export const STREAM_NAMES: Record<string, string> = {
  subscription: "Subscriptions",
  publishing_fee: "Publishing fees",
  commission: "Booking commission",
  website_ads: "Website ads",
  ai_credits: "AI credit packs",
  other: "Other",
};

export const CATEGORY_NAMES: Record<string, string> = {
  digital: "Digital platforms",
  mobile: "Mobile and game ads",
  billboard_marketplace: "Billboard marketplaces",
  billboard_owner: "Billboard and screen owners",
  tv: "TV and streaming",
  cinema_audio: "Cinema and audio",
};

export const REGION_NAMES: Record<string, string> = {
  global: "Worldwide",
  us: "United States",
  uk: "United Kingdom",
  nordics: "Nordics",
  europe: "Europe",
  africa: "Africa",
  china: "China",
  asia_pacific: "Asia-Pacific",
  middle_east: "Middle East",
  americas: "Americas",
  russia: "Russia",
};

export const ROUTE_NAMES: Record<string, string> = {
  api: "API",
  partner: "Partner program",
  exchange: "Exchange",
  sales: "Sales deal",
  agency: "Local agency",
  blocked: "Hold",
};

export const STATUS_NAMES: Record<string, string> = {
  not_started: "Not started",
  researching: "Researching",
  applied: "Applied",
  in_review: "In review",
  approved: "Approved",
  live: "Live",
  paused: "Paused",
  rejected: "Rejected",
  on_hold: "On hold",
};
