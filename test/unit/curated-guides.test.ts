import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_CITIES, curatedRoute, findCuratedCity, isCuratedPlaceId } from '../../src/shared/curatedGuides.ts';
import { BRUSSELS, PRAGUE, PRAGUE_ROAD, isBrusselsPrague } from '../../src/shared/prague.ts';
import { curatedCityGuide, curatedEventContext, pragueGuide } from '../../src/server/services/pragueGuide.ts';
import { parseOfficialPragueEvents } from '../../src/server/services/pragueRefresh.ts';
import type { Place } from '../../src/shared/types.ts';

test('curated cities match by local name and country, not by name alone', () => {
  assert.equal(findCuratedCity({ ...PRAGUE, name: 'Praha', cityName: 'Praha' })?.id, 'prague');
  assert.equal(findCuratedCity({ name: 'Prague', cityName: 'Prague', countryCode: 'US' } as Place), null);
  assert.equal(findCuratedCity(null), null);
});

test('curated routes work in both directions and keep the Prague compatibility exports', () => {
  assert.equal(curatedRoute(BRUSSELS, PRAGUE), PRAGUE_ROAD);
  assert.equal(curatedRoute(PRAGUE, BRUSSELS), PRAGUE_ROAD);
  assert.equal(isBrusselsPrague(PRAGUE, BRUSSELS), true);
  assert.equal(curatedRoute(BRUSSELS, BRUSSELS), null);
});

test('Prague guide output is unchanged by the move to data', () => {
  const guide = pragueGuide(PRAGUE, new Date('2026-12-13'));
  assert.deepEqual(guide.dining.map(p => p.placeId), ['prague-guide:maitrea', 'prague-guide:lehka-hlava']);
  assert.deepEqual(guide.sights.map(p => p.name), ['Charles Bridge', 'Prague Castle']);
  assert(isCuratedPlaceId('prague-guide:maitrea'));
  assert(!isCuratedPlaceId('osm:node/1'));
  const html = '<script type="application/ld+json">{"@type":"Event","name":"Wenceslas Square Christmas Market","startDate":"2026-11-28","endDate":"2027-01-06"}</script>';
  assert.deepEqual(parseOfficialPragueEvents(html, '2026-12-20', '2026-12-22', new Date('2026-12-14'))?.events.map(e => e.id), ['wenceslas']);
});

test('a new city works by adding data only', () => {
  const city = {
    id: 'testville', names: ['testville'],
    place: { name: 'Testville', cityName: 'Testville', kind: 'city', lat: 1, lng: 2, countryCode: 'XX', timeZone: 'UTC', airports: [], source: 'travel-compass-guide' } as Place,
    guide: {
      checkedAt: '2026-12-10T00:00:00Z', attribution: 'Test',
      venues: [{ id: 'cafe', group: 'dining' as const, name: 'Green Cafe', address: '1 Main St', lat: 1, lng: 2, website: 'https://example.com/', type: 'restaurant' as const, summary: 'Vegetarian.' }],
      events: { title: 'Fair', sourceUrl: 'https://example.com/fair', checkedAt: '2026-12-10T00:00:00Z',
        items: [{ id: 'fair', name: 'Winter Fair', matchName: 'winter fair', address: 'Square', lat: 1, lng: 2, first: '2026-12-01', last: '2026-12-31', hours: null }] },
    },
  };
  CURATED_CITIES.push(city);
  try {
    assert.deepEqual(curatedCityGuide(city.place, new Date('2026-12-13')).dining.map(p => p.placeId), ['testville-guide:cafe']);
    assert.equal(curatedEventContext(city.place, '2026-12-20', '2026-12-21', new Date('2026-12-13'))?.events.length, 1);
    assert.equal(curatedEventContext(city.place, '2026-12-20', '2026-12-21', new Date('2026-12-30'))?.events.length, 0);
  } finally { CURATED_CITIES.pop(); }
});
