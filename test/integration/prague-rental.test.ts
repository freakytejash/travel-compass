import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness, signUp } from '../helpers/harness.ts';
import { BRUSSELS, PRAGUE } from '../../src/shared/prague.ts';

// Exercise the real HTTP and worker flow against the disposable test database, with public providers disabled.
test('Brussels–Prague rental draft survives unavailable venue and transport feeds', async () => {
  const h = await startHarness({}, mocks => ({
    places: { ...mocks.places, name: 'offline', configured: () => false, async textSearch() { throw new Error('Public venue service unavailable'); } },
    ai: { ...mocks.ai, name: 'offline', configured: () => false },
  }));
  try {
    h.clock.now = new Date('2026-12-10T09:00:00Z');
    const c = await signUp(h, 'prague-test@example.com');
    await c.put('/api/profile', { diet:'vegetarian', timeZone:'Europe/Brussels', currency:'EUR' });
    const startDate = '2026-12-17', endDate = '2026-12-20';
    const created = await c.post('/api/trips', { origin: BRUSSELS, startDate, endDate,
      stops: [{ place: PRAGUE, arriveDate: startDate, departDate: endDate }],
      journey: { mode:'rental', departTime:'08:00', returnTime:'08:00' } });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const id = created.body.id;
    assert.equal((await c.get(`/api/trips/${id}`)).body.travelAdvice.mode, 'rental');
    const season = await c.get(`/api/trips/${id}/seasonal`);
    assert.equal(season.body[0].verified, true);
    assert.equal(season.body[0].pragueMarkets.length, 3);
    const transport = await c.post(`/api/trips/${id}/transport`, { legIndex: 0, time:'08:00' });
    assert.equal(transport.status, 503, JSON.stringify(transport.body));
    assert.equal(transport.body.error.code, 'service_unavailable');
    assert.equal((await c.post(`/api/trips/${id}/plan`, {})).status, 200);
    assert.match((await c.get(`/api/trips/${id}`)).body.trip.planMessage, /Queued/);
    await h.worker.drain();
    const result = await c.get(`/api/trips/${id}`);
    assert.equal(result.body.days.length, 4, JSON.stringify(result.body.trip));
    assert.equal(result.body.trip.planStatus, 'incomplete');
    const items = result.body.days.flatMap((day: any) => day.items);
    const markets = items.filter((item: any) => item.title.includes('Christmas Market') && item.sources.some((source: any) => source.provider === 'official_event'));
    assert.deepEqual(markets.map((item: any) => item.title), ['Old Town Square Christmas Market', 'Wenceslas Square Christmas Market']);
    assert(items.some((item: any) => ['Maitrea', 'Lehká hlava'].includes(item.venue?.name) && item.sources.some((source: any) => source.provider === 'official_venue')));
    assert(items.some((item: any) => item.kind === 'travel' && /rental car/.test(item.title)));
    assert.equal((await c.get(`/api/trips/${id}/notifications`)).body.length, 0);
  } finally { await h.close(); }
});
