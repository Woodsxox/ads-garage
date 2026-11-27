import Stripe from 'stripe';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RevenueEntry } from '../src/analytics/analytics.entities.js';
import { dayOf } from '../src/common/util/days.js';
import { User } from '../src/users/user.entity.js';
import { sampleDesign } from './helpers/sample-design.js';
import { bearer, createTestApp, grantPlan, registerUser, type TestApp } from './helpers/test-app.js';

/** Registers a user, gives them the admin role, and signs in again so the token carries it. */
async function adminToken(t: TestApp): Promise<string> {
  const user = await registerUser(t);
  await t.app.get(DataSource).getRepository(User).update({ id: user.userId }, { role: 'admin' });
  const res = await t.http().post('/api/v1/auth/login').send({ email: user.email, password: user.password }).expect(200);
  return res.body.accessToken;
}

describe('admin (e2e)', () => {
  let t: TestApp;
  let admin: string;
  const get = (url: string, token = admin) => t.http().get(`/api/v1${url}`).set(bearer(token));
  const post = (url: string, body?: object, token = admin) => t.http().post(`/api/v1${url}`).set(bearer(token)).send(body);

  beforeAll(async () => {
    t = await createTestApp();
    admin = await adminToken(t);
  });
  afterAll(async () => {
    await t.close();
  });

  describe('access', () => {
    it('needs a token', async () => {
      await t.http().get('/api/v1/admin/overview').expect(401);
    });

    it('refuses a regular user on every admin route', async () => {
      const user = await registerUser(t);
      for (const url of ['/admin/overview', '/admin/series', '/admin/users', '/admin/partners', '/admin/system', '/admin/revenue']) {
        const res = await get(url, user.accessToken).expect(403);
        expect(res.body.code).toBe('FORBIDDEN');
      }
      await post('/admin/campaigns/sync', undefined, user.accessToken).expect(403);
    });

    it('validates the range', async () => {
      await get('/admin/overview?days=0').expect(400);
      await get('/admin/overview?days=366').expect(400);
      await get('/admin/overview?days=abc').expect(400);
    });
  });

  describe('overview and series', () => {
    it('reports users, plans and trends for the range', async () => {
      const res = await get('/admin/overview?days=7').expect(200);
      expect(res.body.range.days).toHaveLength(7);
      expect(res.body.range.to).toBe(dayOf(new Date()));
      expect(res.body.users.total).toBeGreaterThanOrEqual(2);
      expect(res.body.users.new.current).toBeGreaterThanOrEqual(2);
      expect(res.body.users.plans.starter + res.body.users.plans.pro + res.body.users.plans.ultra).toBe(res.body.users.total);
      expect(res.body.partners.total).toBe(230);
      expect(res.body.sampleData).toBe(false);
    });

    it('returns one value per day for every series', async () => {
      const res = await get('/admin/series?days=14').expect(200);
      expect(res.body.days).toHaveLength(14);
      for (const series of [res.body.signups, res.body.designs, res.body.aiCredits, res.body.platform.impressions, res.body.website.earningsCents]) {
        expect(series).toHaveLength(14);
      }
      expect(res.body.signups.at(-1)).toBeGreaterThanOrEqual(2);
    });
  });

  describe('first-party ad events', () => {
    it('accepts a batch without a token and counts it', async () => {
      const res = await t
        .http()
        .post('/api/v1/analytics/events')
        .send({
          events: [
            { source: 'website', adId: 'home-banner', type: 'impression' },
            { source: 'website', adId: 'home-banner', type: 'impression' },
            { source: 'website', adId: 'home-banner', type: 'click' },
            { source: 'demo', adId: 'tire-spin', type: 'step', detail: 'step-1' },
          ],
        })
        .expect(202);
      expect(res.body).toEqual({ accepted: 4 });

      const report = await get('/admin/ad-events?days=1').expect(200);
      expect(report.body.byType.website).toMatchObject({ impression: 2, click: 1 });
      expect(report.body.byType.demo).toMatchObject({ step: 1 });
      const banner = report.body.topAds.find((ad: { adId: string }) => ad.adId === 'home-banner');
      expect(banner).toMatchObject({ source: 'website', total: 3 });

      const site = await get('/admin/website-ads?days=1').expect(200);
      expect(site.body.placements).toContainEqual({ placement: 'home-banner', impressions: 2, clicks: 1 });
    });

    it('rejects unknown sources, types, bad ids and oversized batches', async () => {
      const send = (events: unknown) => t.http().post('/api/v1/analytics/events').send({ events });
      await send([{ source: 'paid', adId: 'x', type: 'impression' }]).expect(400);
      await send([{ source: 'demo', adId: 'x', type: 'purchase' }]).expect(400);
      await send([{ source: 'demo', adId: 'Has Spaces', type: 'click' }]).expect(400);
      await send([{ source: 'demo', adId: 'x', type: 'click', at: '2020-01-01' }]).expect(400);
      await send([]).expect(400);
      await send(Array.from({ length: 51 }, () => ({ source: 'demo', adId: 'x', type: 'click' }))).expect(400);
    });
  });

  describe('platform results', () => {
    it('imports simulated daily results for published campaigns', async () => {
      const user = await registerUser(t);
      await grantPlan(t, user.userId, 'pro');
      const project = await t.http().post('/api/v1/projects').set(bearer(user.accessToken)).send(sampleDesign()).expect(201);
      await t.http().post('/api/v1/integrations/accounts/google-ads/connect').set(bearer(user.accessToken)).expect(200);
      const today = dayOf(new Date());
      await t
        .http()
        .post('/api/v1/integrations/campaigns')
        .set(bearer(user.accessToken))
        .send({ projectId: project.body.id, platformId: 'google-ads', name: 'Launch', objective: 'traffic', dailyBudget: 40, startDate: today, endDate: today, audience: 'Everyone' })
        .expect(201);

      const sync = await post('/admin/campaigns/sync?days=3').expect(200);
      expect(sync.body).toMatchObject({ imported: true, simulated: true });
      expect(sync.body.rows).toBeGreaterThanOrEqual(1);
      // A second sync replaces the same rows rather than adding more.
      const again = await post('/admin/campaigns/sync?days=3').expect(200);
      expect(again.body.rows).toBe(sync.body.rows);

      const report = await get('/admin/campaigns?days=1').expect(200);
      const launch = report.body.items.find((c: { name: string }) => c.name === 'Launch');
      expect(launch).toMatchObject({ platformId: 'google-ads', userEmail: user.email, simulated: true });
      expect(launch.impressions).toBeGreaterThan(0);
      expect(launch.spendCents).toBeLessThanOrEqual(4000);
      expect(report.body.byPlatform.find((p: { platformId: string }) => p.platformId === 'google-ads').campaigns).toBeGreaterThanOrEqual(1);
    });
  });

  describe('website ads', () => {
    it('imports simulated earnings and records each day once in the revenue ledger', async () => {
      const first = await post('/admin/website-ads/sync?days=2').expect(200);
      expect(first.body).toMatchObject({ imported: true, simulated: true, rows: 12 });
      await post('/admin/website-ads/sync?days=2').expect(200);

      const entries = await t.app
        .get(DataSource)
        .getRepository(RevenueEntry)
        .countBy({ stream: 'website_ads' });
      expect(entries).toBe(2);

      const report = await get('/admin/website-ads?days=2').expect(200);
      expect(report.body.provider).toMatchObject({ network: 'adsense', simulated: true, connected: true });
      expect(report.body.units).toHaveLength(6);
      expect(report.body.totals.earningsCents).toBeGreaterThan(0);

      const revenue = await get('/admin/revenue?days=2').expect(200);
      const usd = revenue.body.totals.find((t: { currency: string }) => t.currency === 'usd');
      expect(usd.amountCents).toBe(usd.simulatedCents);
      expect(revenue.body.byStream.find((s: { stream: string }) => s.stream === 'website_ads').entries).toBe(2);
    });
  });

  describe('partners', () => {
    it('seeds the full catalog, with restricted markets on hold', async () => {
      const summary = await get('/admin/partners/summary').expect(200);
      expect(summary.body.total).toBe(230);
      expect(summary.body.verified).toBe(77);
      expect(summary.body.byStatus.on_hold).toBe(5);
    });

    it('filters by category, region and text', async () => {
      const res = await get('/admin/partners?category=billboard_owner&region=africa&q=lagos').expect(200);
      expect(res.body.length).toBeGreaterThanOrEqual(3);
      expect(res.body.every((p: { category: string; region: string }) => p.category === 'billboard_owner' && p.region === 'africa')).toBe(true);
      await get('/admin/partners?status=sleeping').expect(400);
    });

    it('updates onboarding and records when the status changed', async () => {
      const [google] = (await get('/admin/partners?q=google ads').expect(200)).body;
      const res = await t
        .http()
        .patch(`/api/v1/admin/partners/${google.id}`)
        .set(bearer(admin))
        .send({ status: 'applied', accessLevel: 'Basic (requested)', contactEmail: 'ads-partner@example.com', nextStep: '  Finish brand verification  ' })
        .expect(200);
      expect(res.body).toMatchObject({ status: 'applied', accessLevel: 'Basic (requested)', nextStep: 'Finish brand verification' });
      expect(res.body.statusChangedAt).not.toBeNull();

      const cleared = await t.http().patch(`/api/v1/admin/partners/${google.id}`).set(bearer(admin)).send({ accessLevel: '' }).expect(200);
      expect(cleared.body.accessLevel).toBeNull();
      expect(cleared.body.statusChangedAt).toBe(res.body.statusChangedAt);

      const summary = await get('/admin/partners/summary').expect(200);
      expect(summary.body.byStatus.applied).toBe(1);
    });

    it('rejects bad updates and unknown partners', async () => {
      const [first] = (await get('/admin/partners').expect(200)).body;
      await t.http().patch(`/api/v1/admin/partners/${first.id}`).set(bearer(admin)).send({ contactEmail: 'not-an-email' }).expect(400);
      await t.http().patch(`/api/v1/admin/partners/${first.id}`).set(bearer(admin)).send({ name: 'Renamed' }).expect(400);
      await t.http().patch('/api/v1/admin/partners/00000000-0000-4000-8000-000000000000').set(bearer(admin)).send({ status: 'live' }).expect(404);
      await t.http().patch('/api/v1/admin/partners/not-a-uuid').set(bearer(admin)).send({ status: 'live' }).expect(400);
    });
  });

  describe('setting a plan without payment', () => {
    it('grants Pro, which unlocks Pro formats for that user, and can take it away again', async () => {
      const user = await registerUser(t);
      const proDesign = sampleDesign({ formatId: '300x600', width: 300, height: 600 });
      await t.http().post('/api/v1/projects').set(bearer(user.accessToken)).send(proDesign).expect(403);

      const res = await t.http().put(`/api/v1/admin/users/${user.userId}/plan`).set(bearer(admin)).send({ plan: 'pro' }).expect(200);
      expect(res.body).toEqual({ userId: user.userId, plan: 'pro' });
      await t.http().post('/api/v1/projects').set(bearer(user.accessToken)).send(proDesign).expect(201);
      expect((await t.http().get('/api/v1/plans/me').set(bearer(user.accessToken)).expect(200)).body.planId).toBe('pro');

      const listed = await get(`/admin/users?q=${encodeURIComponent(user.email)}`).expect(200);
      expect(listed.body.items[0]).toMatchObject({ plan: 'pro', planSource: 'manual' });

      await t.http().put(`/api/v1/admin/users/${user.userId}/plan`).set(bearer(admin)).send({ plan: 'starter' }).expect(200);
      expect((await t.http().get('/api/v1/plans/me').set(bearer(user.accessToken)).expect(200)).body.planId).toBe('starter');
    });

    it('refuses to override a paid subscription', async () => {
      const user = await registerUser(t);
      await grantPlan(t, user.userId, 'pro'); // As a payment webhook would, with a provider subscription id.
      const res = await t.http().put(`/api/v1/admin/users/${user.userId}/plan`).set(bearer(admin)).send({ plan: 'ultra' }).expect(409);
      expect(res.body.code).toBe('PAID_SUBSCRIPTION');
    });

    it('validates the plan and the user, and is admin-only', async () => {
      const user = await registerUser(t);
      await t.http().put(`/api/v1/admin/users/${user.userId}/plan`).set(bearer(admin)).send({ plan: 'gold' }).expect(400);
      await t.http().put('/api/v1/admin/users/00000000-0000-4000-8000-000000000000/plan').set(bearer(admin)).send({ plan: 'pro' }).expect(404);
      await t.http().put(`/api/v1/admin/users/${user.userId}/plan`).set(bearer(user.accessToken)).send({ plan: 'ultra' }).expect(403);
    });
  });

  describe('users and system', () => {
    it('lists and searches users with their plan', async () => {
      const pro = await registerUser(t, { email: `findme-${Date.now()}@example.com` });
      await grantPlan(t, pro.userId, 'pro');
      const res = await get(`/admin/users?q=findme`).expect(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0]).toMatchObject({ email: pro.email, plan: 'pro', role: 'user', designs: 0 });

      const page = await get('/admin/users?pageSize=1&page=2').expect(200);
      expect(page.body.items).toHaveLength(1);
      expect(page.body.total).toBeGreaterThan(1);
      // A LIKE wildcard in the search is matched literally.
      expect((await get('/admin/users?q=%25').expect(200)).body.total).toBe(0);
    });

    it('reports what is connected and what is simulated', async () => {
      const res = await get('/admin/system').expect(200);
      expect(res.body).toMatchObject({
        environment: 'test',
        database: 'sqlite',
        billing: { configured: false },
        platformConnector: { simulated: true },
        simulationAllowed: true,
        sampleData: false,
      });
      expect(res.body.counts.users).toBeGreaterThan(0);
    });
  });
});

describe('admin with simulation off (e2e)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp({ env: { ANALYTICS_SIMULATE: 'false', ADSENSE_ACCOUNT_ID: 'pub-1234567890123456' } });
  });
  afterAll(async () => {
    await t.close();
  });

  it('imports nothing and says why', async () => {
    const token = await adminToken(t);
    const site = await t.http().post('/api/v1/admin/website-ads/sync').set(bearer(token)).expect(200);
    expect(site.body).toMatchObject({ imported: false, rows: 0 });
    expect(site.body.reason).toMatch(/not connected/i);
    const campaigns = await t.http().post('/api/v1/admin/campaigns/sync').set(bearer(token)).expect(200);
    expect(campaigns.body).toMatchObject({ imported: false, rows: 0 });

    const report = await t.http().get('/api/v1/admin/website-ads').set(bearer(token)).expect(200);
    expect(report.body.provider).toMatchObject({ connected: false, simulated: false, accountId: 'pub-1234567890123456' });
  });
});

describe('revenue from Stripe (e2e)', () => {
  const WEBHOOK_SECRET = 'whsec_test_secret';
  const signer = new Stripe('sk_test_signer_only');
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp({ env: { STRIPE_SECRET_KEY: 'sk_test_dummy', STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET } });
  });
  afterAll(async () => {
    await t.close();
  });

  const deliver = (event: object) => {
    const payload = JSON.stringify(event);
    return t
      .http()
      .post('/api/v1/billing/webhook')
      .set('stripe-signature', signer.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET }))
      .set('content-type', 'application/json')
      .send(payload);
  };
  const now = () => Math.floor(Date.now() / 1000);

  it('records paid invoices once, links them to the user, and nets refunds', async () => {
    const user = await registerUser(t);
    await grantPlan(t, user.userId, 'pro'); // Gives the user customer id `cus_<first 8 of id>`.
    const customer = `cus_${user.userId.slice(0, 8)}`;
    const invoice = { id: 'evt_inv_1', object: 'event', type: 'invoice.paid', created: now(), data: { object: { id: 'in_1', object: 'invoice', amount_paid: 2400, currency: 'usd', customer } } };

    await deliver(invoice).expect(200);
    await deliver(invoice).expect(200); // Redelivery.
    await deliver({ ...invoice, id: 'evt_inv_1b' }).expect(200); // Same invoice under a new event id.
    await deliver({ id: 'evt_free', object: 'event', type: 'invoice.paid', created: now(), data: { object: { id: 'in_free', object: 'invoice', amount_paid: 0, currency: 'usd', customer } } }).expect(200);

    const refund = (id: string, amount: number) => ({
      id,
      object: 'event',
      type: 'charge.refunded',
      created: now(),
      data: { object: { id: 'ch_1', object: 'charge', amount_refunded: amount, currency: 'usd', customer } },
    });
    await deliver(refund('evt_ref_1', 1000)).expect(200);
    await deliver(refund('evt_ref_2', 1500)).expect(200); // A second partial refund: the running total grows.

    const rows = await t.app.get(DataSource).getRepository(RevenueEntry).find({ order: { amountCents: 'DESC' } });
    expect(rows.map((r) => [r.reference, r.amountCents, r.userId])).toEqual([
      ['stripe:invoice:in_1', 2400, user.userId],
      ['stripe:refund:ch_1', -1500, user.userId],
    ]);
    expect(rows[0].description).toBe('Pro subscription payment');

    // The account goes; the money stays on the books.
    await t.http().delete('/api/v1/users/me').set(bearer(user.accessToken)).send({ password: user.password }).expect(204);
    const after = await t.app.get(DataSource).getRepository(RevenueEntry).findOneByOrFail({ reference: 'stripe:invoice:in_1' });
    expect(after.userId).toBeNull();
  });
});
