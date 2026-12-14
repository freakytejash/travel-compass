import { sourceFreshness } from '../../shared/sourceFreshness.ts';
import { CURATED_CITIES, curatedCity, curatedPlaceIdPrefix, findCuratedCity, isCuratedPlaceId, type CuratedCity, type CuratedEvent, type CuratedVenue } from '../../shared/curatedGuides.ts';
import type { Place } from '../../shared/types.ts';
import type { PlaceResult } from '../integrations/types.ts';

// Curated guides for any city that has one in src/shared/curatedGuides.ts.
// The prague* names below are kept so existing callers and tests keep working.

const PRAGUE = curatedCity('prague');
export const PRAGUE_MARKETS: CuratedEvent[] = PRAGUE.guide!.events!.items;

export function curatedEventContext(place: Place, start: string, end: string, now = new Date()) {
  const events = findCuratedCity(place)?.guide?.events;
  if (!events) return null;
  const overlapping = events.items.filter(event => event.first <= end && event.last >= start);
  const freshness = sourceFreshness({ url: events.sourceUrl, provider: 'curated_event', title: events.title, retrievedAt: events.checkedAt }, now);
  return overlapping.length ? { events: freshness.expired ? [] : overlapping, sourceUrl: events.sourceUrl, retrievedAt: events.checkedAt, ...freshness } : null;
}

function guidePlace(city: CuratedCity, id: string, venue: Pick<CuratedVenue, 'name' | 'address' | 'lat' | 'lng' | 'website' | 'type' | 'summary'>): PlaceResult {
  const dining = venue.type === 'restaurant';
  return {
    placeId: curatedPlaceIdPrefix(city.id) + id, name: venue.name, address: venue.address, lat: venue.lat, lng: venue.lng,
    website: venue.website, summary: venue.summary,
    mapsUrl: 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query: `${venue.name}, ${venue.address}` }),
    weekdayDescriptions: null, priceLevel: null, priceRange: null, rating: null,
    servesVegetarianFood: dining ? true : null, servesBreakfast: dining ? false : null,
    servesLunch: dining ? true : null, servesDinner: dining ? true : null, reservable: null,
    types: [venue.type], businessStatus: null, attributions: [city.guide?.attribution ?? 'Curated guide'],
  };
}

export function curatedCityGuide(place: Place, now = new Date()) {
  const city = findCuratedCity(place), guide = city?.guide;
  const empty = { sights: [] as PlaceResult[], indoor: [] as PlaceResult[], dining: [] as PlaceResult[] };
  if (!city || !guide) return empty;
  const source = guide.events?.sourceUrl ?? guide.venues[0]?.website ?? '';
  if (sourceFreshness({ url: source, provider: 'curated_venue', title: `${city.place.name} guide`, retrievedAt: guide.checkedAt }, now).expired) return empty;
  for (const venue of guide.venues) empty[venue.group].push(guidePlace(city, venue.id, venue));
  return empty;
}

export function curatedGuideSource(place: PlaceResult) {
  if (!isCuratedPlaceId(place.placeId) || !place.website) return null;
  const city = CURATED_CITIES.find(c => place.placeId.startsWith(curatedPlaceIdPrefix(c.id)));
  return { url: place.website, title: `${place.name} – official site`, provider: 'curated_venue', retrievedAt: city?.guide?.checkedAt ?? PRAGUE.guide!.checkedAt };
}

export function curatedEventPlace(place: Place | null, event: CuratedEvent) {
  const city = findCuratedCity(place) ?? PRAGUE;
  return guidePlace(city, `market-${event.id}`, { ...event, website: city.guide?.events?.sourceUrl ?? '', type: 'tourist_attraction', summary: 'Open during the official market dates.' });
}

// Compatibility names used by planning, seasonal context and tests.
export const pragueMarketContext = (place: Place, start: string, end: string, now = new Date()) =>
  findCuratedCity(place)?.id === 'prague' ? curatedEventContext(place, start, end, now) : null;
export const pragueGuide = (place: Place, now = new Date()) =>
  findCuratedCity(place)?.id === 'prague' ? curatedCityGuide(place, now) : { sights: [], indoor: [], dining: [] };
export const pragueGuideSource = curatedGuideSource;
export const pragueMarketPlace = (event: CuratedEvent) => curatedEventPlace(PRAGUE.place, event);
