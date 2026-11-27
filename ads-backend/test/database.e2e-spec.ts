import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DataSource } from 'typeorm';
import { ENTITIES } from '../src/database/entities.js';
import { createTestApp, type TestApp } from './helpers/test-app.js';

describe('database (e2e)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(async () => {
    await t.close();
  });

  it('creates a table for every listed entity, with unique names', () => {
    const metadata = t.app.get(DataSource).entityMetadatas;
    expect(metadata).toHaveLength(ENTITIES.length);
    const tables = metadata.map((m) => m.tableName);
    expect(new Set(tables).size).toBe(tables.length);
    expect(tables.sort()).toEqual(
      [
        'ad_events',
        'ai_usage',
        'billing_events',
        'campaigns',
        'connected_accounts',
        'lesson_progress',
        'partners',
        'platform_metrics_daily',
        'projects',
        'refresh_tokens',
        'revenue_entries',
        'subscriptions',
        'user_badges',
        'users',
        'website_ad_earnings_daily',
      ].sort(),
    );
  });

  it('turns on foreign keys, so deleting a user really cascades', async () => {
    const [row] = await t.app.get(DataSource).query('PRAGMA foreign_keys');
    expect(row.foreign_keys).toBe(1);
  });
});
