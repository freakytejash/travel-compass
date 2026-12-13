import { sourceFreshness } from '../../shared/sourceFreshness.ts';
import { isPrague } from '../../shared/prague.ts';
import type { Place } from '../../shared/types.ts';
import type { PlaceResult } from '../integrations/types.ts';

const checkedAt = '2026-12-10T00:00:00Z';
const marketsUrl = 'https://prague.eu/en/christmas-markets/';

export const PRAGUE_MARKETS = [
  { id: 'old-town', name: 'Old Town Square Christmas Market', address: 'Staroměstské náměstí, Prague 1', lat: 50.0877, lng: 14.4211, first: '2026-11-28', last: '2027-01-06', hours: null },
  { id: 'wenceslas', name: 'Wenceslas Square Christmas Market', address: 'Václavské náměstí, Prague 1', lat: 50.0815, lng: 14.4256, first: '2026-11-28', last: '2027-01-06', hours: { open: 600, close: 1320 } },
  { id: 'miru', name: 'Náměstí Míru Christmas Market', address: 'Náměstí Míru, Prague 2', lat: 50.0753, lng: 14.4362, first: '2026-11-20', last: '2026-12-24', hours: { open: 600, close: 1200 } },
];

export function pragueMarketContext(place: Place, start: string, end: string, now = new Date()) {
  if (!isPrague(place)) return null;
  const events = PRAGUE_MARKETS.filter(event => event.first <= end && event.last >= start);
  const freshness = sourceFreshness({ url: marketsUrl, provider: 'curated_event', title: 'Prague guide', retrievedAt: checkedAt }, now);
  return events.length ? { events: freshness.expired ? [] : events, sourceUrl: marketsUrl, retrievedAt: checkedAt, ...freshness } : null;
}

function guidePlace(id: string, name: string, address: string, lat: number, lng: number, website: string, type: string, summary: string): PlaceResult {
  const dining = type === 'restaurant';
  return {
    placeId: `prague-guide:${id}`, name, address, lat, lng, website, summary,
    mapsUrl: 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query: `${name}, ${address}` }),
    weekdayDescriptions: null, priceLevel: null, priceRange: null, rating: null,
    servesVegetarianFood: dining ? true : null, servesBreakfast: dining ? false : null,
    servesLunch: dining ? true : null, servesDinner: dining ? true : null, reservable: null,
    types: [type], businessStatus: null, attributions: ['Venue or Prague City Tourism'],
  };
}

export function pragueGuide(place: Place, now = new Date()) {
  if (!isPrague(place) || sourceFreshness({url:marketsUrl,provider:'curated_venue',title:'Prague guide',retrievedAt:checkedAt},now).expired) return { sights: [], indoor: [], dining: [] };
  return {
    sights: [
      guidePlace('bridge', 'Charles Bridge', 'Karlův most, Prague 1', 50.0865, 14.4114, 'https://prague.eu/en/objevujte/charles-bridge-karluv-most/', 'tourist_attraction', 'Historic pedestrian bridge across the Vltava.'),
      guidePlace('castle', 'Prague Castle', 'Hradčany, Prague 1', 50.0909, 14.4004, 'https://www.hrad.cz/en/prague-castle-for-visitors', 'tourist_attraction', 'Castle district. Check which buildings are open.'),
    ],
    indoor: [guidePlace('museum', 'National Museum', 'Václavské náměstí 68, Prague 1', 50.0794, 14.4305, 'https://www.nm.cz/en/visit-us/buildings/historical-building-of-the-national-museum', 'museum', 'Indoor option for poor weather.')],
    dining: [
      guidePlace('maitrea', 'Maitrea', 'Týnská ulička 6, Prague 1', 50.0885, 14.4222, 'https://www.restaurace-maitrea.cz/en/', 'restaurant', 'Vegetarian and vegan restaurant near Old Town Square.'),
      guidePlace('lehka-hlava', 'Lehká hlava', 'Boršov 280/2, Prague 1', 50.0847, 14.4146, 'https://www.lehkahlava.cz/en/contact/', 'restaurant', 'Meat-free menu near Charles Bridge.'),
    ],
  };
}

export function pragueGuideSource(place: PlaceResult) {
  return place.placeId.startsWith('prague-guide:') && place.website ? { url: place.website, title: `${place.name} – official site`, provider: 'curated_venue', retrievedAt: checkedAt } : null;
}

export function pragueMarketPlace(event: typeof PRAGUE_MARKETS[number]) {
  return guidePlace(`market-${event.id}`, event.name, event.address, event.lat, event.lng, marketsUrl, 'tourist_attraction', 'Open during the official market dates.');
}
