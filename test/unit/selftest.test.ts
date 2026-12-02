import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selfTest } from '../../src/server/services/selftest.ts';
import { mockProviders } from '../helpers/mocks.ts';
import { loadConfig } from '../../src/server/config.ts';
import type { AppContext } from '../../src/server/context.ts';

test('self-test rejects empty data, keeps paid/quota searches opt-in, and never claims delivery', async () => {
  const p = mockProviders();
  p.weather.forDates = async () => ({});
  p.places.textSearch = async () => [];
  const cfg = loadConfig(); cfg.serpapi.apiKey = undefined; cfg.telegram.token = undefined;
  const ctx = { providers: p, cfg, now: () => new Date('2027-02-01T09:00:00Z'), db: { query: async () => ({ rows: [{ v: 'PostgreSQL 17 test' }] }) } } as unknown as AppContext;
  const report = await selfTest(ctx, { adminEmail: 'admin@example.com' });
  const status = (key: string) => report.results.find((x) => x.key === key)?.status;
  assert.equal(status('weather'), 'failed'); assert.equal(status('venues'), 'failed');
  assert.equal(status('hotels'), 'skipped'); assert.equal(status('flights'), 'skipped');
  assert.equal(status('email'), 'skipped'); assert.equal(p.mailer.outbox.length, 0);
  assert.equal(status('reminders'), 'configured');
  assert.equal(p.stays[0].calls.length, 0); assert.equal(p.flights.calls.length, 0);
  assert.ok(!report.summary.includes('Everything'));
  const searched = await selfTest(ctx, { adminEmail: 'admin@example.com', hotelSearch: true });
  assert.equal(searched.results.find((x) => x.key === 'hotels')?.status, 'ok');
  assert.equal(p.stays[0].calls.length, 1);
});
