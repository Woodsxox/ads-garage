import { describe, expect, it } from 'vitest';
import { bucketByDay, changePct, dayOf, endOfDay, lastDays, startOfDay } from './days.js';

describe('days', () => {
  it('lists the last n UTC days, oldest first, including the end day', () => {
    expect(lastDays(3, new Date('2026-03-01T23:59:00Z'))).toEqual(['2026-02-27', '2026-02-28', '2026-03-01']);
    expect(lastDays(1, new Date('2026-01-01T00:00:00Z'))).toEqual(['2026-01-01']);
  });

  it('crosses a leap day and a year boundary', () => {
    expect(lastDays(3, new Date('2028-03-01T10:00:00Z'))).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
    expect(lastDays(2, new Date('2027-01-01T05:00:00Z'))).toEqual(['2026-12-31', '2027-01-01']);
  });

  it('gives day bounds in UTC', () => {
    expect(startOfDay('2026-05-04').toISOString()).toBe('2026-05-04T00:00:00.000Z');
    expect(endOfDay('2026-05-04').toISOString()).toBe('2026-05-05T00:00:00.000Z');
    expect(dayOf(new Date('2026-05-04T23:59:59.999Z'))).toBe('2026-05-04');
  });

  it('buckets dates into days, with optional weights, ignoring dates outside', () => {
    const days = ['2026-01-01', '2026-01-02'];
    const dates = [new Date('2026-01-01T01:00:00Z'), new Date('2026-01-02T22:00:00Z'), new Date('2026-01-02T03:00:00Z'), new Date('2026-01-05T00:00:00Z')];
    expect(bucketByDay(days, dates)).toEqual([1, 2]);
    expect(bucketByDay(days, dates, [5, 1, 2, 100])).toEqual([5, 3]);
  });

  it('computes percent change, with null when there is no baseline', () => {
    expect(changePct(150, 100)).toBe(50);
    expect(changePct(1, 3)).toBe(-66.7);
    expect(changePct(0, 0)).toBe(0);
    expect(changePct(5, 0)).toBeNull();
  });
});
