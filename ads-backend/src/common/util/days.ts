/**
 * Calendar days in UTC, as `YYYY-MM-DD` strings. Analytics tables store the day as a string so
 * grouping by day is the same plain `GROUP BY` on SQLite and PostgreSQL.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export const dayOf = (date: Date): string => date.toISOString().slice(0, 10);

/** The `count` days ending with `end` (inclusive), oldest first. */
export function lastDays(count: number, end: Date = new Date()): string[] {
  const last = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  return Array.from({ length: count }, (_, i) => dayOf(new Date(last - (count - 1 - i) * DAY_MS)));
}

/** Midnight UTC at the start of a `YYYY-MM-DD` day. */
export const startOfDay = (day: string): Date => new Date(`${day}T00:00:00.000Z`);

/** Midnight UTC at the end of a `YYYY-MM-DD` day, which is the start of the next day. */
export const endOfDay = (day: string): Date => new Date(startOfDay(day).getTime() + DAY_MS);

/** Counts dates into the given days. Dates outside the range are ignored. */
export function bucketByDay(days: readonly string[], dates: readonly Date[], weights?: readonly number[]): number[] {
  const index = new Map(days.map((day, i) => [day, i]));
  const out: number[] = Array.from({ length: days.length }, () => 0);
  dates.forEach((date, i) => {
    const at = index.get(dayOf(date));
    if (at !== undefined) out[at] += weights ? weights[i] : 1;
  });
  return out;
}

/** Percentage change from `previous` to `current`, or null when there is nothing to compare with. */
export function changePct(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}
