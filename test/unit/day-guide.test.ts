import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayRoutes, carryList, dayCosts, myMapsCsv } from '../../src/shared/dayGuide.ts';
import type { ItineraryItem } from '../../src/shared/types.ts';
const item = (n: number): ItineraryItem => ({ kind: 'hike', startLocal: '2027-03-10T09:00:00', endLocal: '2027-03-10T11:00:00', title: 'Trail', venue: { name: `Stop ${n}`, address: 'Street, town', lat: 28 + n / 100, lng: -16, mapsUrl: 'https://maps.google.com/' }, why: 'Walk', bookingRequired: 'recommended', uncertainty: '', sources: [], retrievedAt: null });
test('day routes preserve order across mobile-sized segments without losing stops', () => {
  const links = dayRoutes(Array.from({ length: 10 }, (_, n) => item(n)));
  assert.equal(links.length, 3);
  const routes = links.map((url) => new URL(url).searchParams);
  assert.equal(routes[0].get('origin'), '28,-16');
  assert.equal(routes[0].get('destination'), routes[1].get('origin'));
  assert.equal(routes[2].get('destination'), '28.09,-16');
  assert.ok(routes.every((r) => (r.get('waypoints')?.split('|').length ?? 0) <= 3));
  assert.deepEqual(dayRoutes([item(0)]), []);
  const invalid = item(0); invalid.venue!.lat = NaN;
  assert.deepEqual(dayRoutes([invalid, item(1)]), []);
});
test('cost notes retain source basis and preparation follows the actual day', () => {
  const it = item(0); it.venue!.price = { text: '€20 per adult', provenance: 'source' };
  assert.deepEqual(dayCosts([it]), [{ name: 'Stop 0', text: '€20 per adult', estimated: false }]);
  assert.ok(carryList([it], 80).includes('Rain jacket'));
  assert.ok(carryList([it]).some((s) => s.includes('Trail shoes')));
});
test('My Maps CSV escapes quotes, commas, multiline text and spreadsheet formulas', () => {
  const it = item(0); it.venue!.name = '=HYPERLINK("bad")'; it.why = 'Line one\nline two';
  const csv = myMapsCsv([{ date: '2027-03-10', items: [it, { ...it, venue: null }] }]);
  assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'));
  assert.ok(csv.includes('"Street, town"'));
  assert.ok(csv.includes('"28","-16"'), 'coordinates remain numeric for My Maps');
  assert.ok(csv.startsWith('\uFEFF"Day","Time","Name","Address"'));
  assert.ok(csv.includes('Line one\nline two'));
});
