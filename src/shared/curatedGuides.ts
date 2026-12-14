import type { Place } from './types.ts';

// Curated, hand-checked destination data lives here, not in planner or view code.
// To add a city or route, add an entry below with its sources and the date it was checked.
// Freshness rules in sourceFreshness.ts decide when each entry must be rechecked.

export type CuratedVenueGroup = 'sights' | 'indoor' | 'dining';

export interface CuratedVenue {
  id: string; group: CuratedVenueGroup; name: string; address: string;
  lat: number; lng: number; website: string;
  type: 'tourist_attraction' | 'museum' | 'restaurant'; summary: string;
}

export interface CuratedEvent {
  id: string; name: string;
  /** Lower-case text an official structured Event name must contain to match this event. */
  matchName: string;
  address: string; lat: number; lng: number;
  first: string; last: string;
  /** Minutes after midnight, or null when the source gives no hours. */
  hours: { open: number; close: number } | null;
}

export interface CuratedPickup { id: string; label: string; maps: string; source: string }

export interface CuratedCity {
  id: string;
  /** Lower-case names that identify the city, in any local spelling. */
  names: string[];
  place: Place;
  /** Rental-car collection points offered when a trip starts here. */
  pickups?: CuratedPickup[];
  guide?: {
    checkedAt: string;
    attribution: string;
    venues: CuratedVenue[];
    events?: { title: string; sourceUrl: string; checkedAt: string; items: CuratedEvent[] };
  };
}

export interface CuratedRoute {
  between: [string, string];
  distanceKm: number; driveMinutes: number; pickupMinutes: number; returnsMinutes: number;
  driveRange: [number, number]; rentalRange: [number, number];
  source: string;
}

export const CURATED_CITIES: CuratedCity[] = [
  {
    id: 'brussels',
    names: ['brussels', 'bruxelles', 'brussel'],
    place: {
      name: 'Brussels', cityName: 'Brussels', kind: 'city', lat: 50.85, lng: 4.35,
      countryCode: 'BE', timeZone: 'Europe/Brussels',
      airports: [{ iata: 'BRU', name: 'Brussels Airport', lat: 50.901, lng: 4.484, timeZone: 'Europe/Brussels' }],
      source: 'travel-compass-guide',
    },
    pickups: [
      { id: 'midi', label: 'Brussels-Midi station', maps: 'Bruxelles-Midi, Place Victor Horta, Brussels', source: 'https://www.sixt.com/car-rental/belgium/brussels/' },
      { id: 'airport', label: 'Brussels Airport (Zaventem)', maps: 'Brussels Airport Car Rental, Zaventem', source: 'https://www.brusselsairport.be/en/passenger/mobility/car-rental' },
      { id: 'city', label: 'Brussels city centre', maps: 'Brussels, Belgium', source: 'https://www.sixt.com/car-rental/belgium/brussels/' },
    ],
  },
  {
    id: 'prague',
    names: ['prague', 'praha'],
    place: {
      name: 'Prague', cityName: 'Prague', kind: 'city', lat: 50.08, lng: 14.44,
      countryCode: 'CZ', timeZone: 'Europe/Prague',
      airports: [{ iata: 'PRG', name: 'Václav Havel Airport Prague', lat: 50.101, lng: 14.260, timeZone: 'Europe/Prague' }],
      source: 'travel-compass-guide',
    },
    guide: {
      checkedAt: '2026-12-10T00:00:00Z',
      attribution: 'Venue or Prague City Tourism',
      venues: [
        { id: 'bridge', group: 'sights', name: 'Charles Bridge', address: 'Karlův most, Prague 1', lat: 50.0865, lng: 14.4114, website: 'https://prague.eu/en/objevujte/charles-bridge-karluv-most/', type: 'tourist_attraction', summary: 'Historic pedestrian bridge across the Vltava.' },
        { id: 'castle', group: 'sights', name: 'Prague Castle', address: 'Hradčany, Prague 1', lat: 50.0909, lng: 14.4004, website: 'https://www.hrad.cz/en/prague-castle-for-visitors', type: 'tourist_attraction', summary: 'Castle district. Check which buildings are open.' },
        { id: 'museum', group: 'indoor', name: 'National Museum', address: 'Václavské náměstí 68, Prague 1', lat: 50.0794, lng: 14.4305, website: 'https://www.nm.cz/en/visit-us/buildings/historical-building-of-the-national-museum', type: 'museum', summary: 'Indoor option for poor weather.' },
        { id: 'maitrea', group: 'dining', name: 'Maitrea', address: 'Týnská ulička 6, Prague 1', lat: 50.0885, lng: 14.4222, website: 'https://www.restaurace-maitrea.cz/en/', type: 'restaurant', summary: 'Vegetarian and vegan restaurant near Old Town Square.' },
        { id: 'lehka-hlava', group: 'dining', name: 'Lehká hlava', address: 'Boršov 280/2, Prague 1', lat: 50.0847, lng: 14.4146, website: 'https://www.lehkahlava.cz/en/contact/', type: 'restaurant', summary: 'Meat-free menu near Charles Bridge.' },
      ],
      events: {
        title: 'Prague City Tourism · Christmas markets',
        sourceUrl: 'https://prague.eu/en/christmas-markets/',
        // Rechecked 2026-12-14 against Prague City Tourism's market list:
        // Old Town Square and Wenceslas Square 28.11.2026-6.1.2027 (Wenceslas 10:00-22:00),
        // Náměstí Míru 20.11.2026-24.12.2026, 10:00-20:00. Dates and hours unchanged.
        checkedAt: '2026-12-14T00:00:00Z',
        items: [
          { id: 'old-town', name: 'Old Town Square Christmas Market', matchName: 'old town square', address: 'Staroměstské náměstí, Prague 1', lat: 50.0877, lng: 14.4211, first: '2026-11-28', last: '2027-01-06', hours: null },
          { id: 'wenceslas', name: 'Wenceslas Square Christmas Market', matchName: 'wenceslas', address: 'Václavské náměstí, Prague 1', lat: 50.0815, lng: 14.4256, first: '2026-11-28', last: '2027-01-06', hours: { open: 600, close: 1320 } },
          { id: 'miru', name: 'Náměstí Míru Christmas Market', matchName: 'náměstí míru', address: 'Náměstí Míru, Prague 2', lat: 50.0753, lng: 14.4362, first: '2026-11-20', last: '2026-12-24', hours: { open: 600, close: 1200 } },
        ],
      },
    },
  },
];

export const CURATED_ROUTES: CuratedRoute[] = [
  {
    between: ['brussels', 'prague'],
    distanceKm: 863, driveMinutes: 600, pickupMinutes: 45, returnsMinutes: 30,
    driveRange: [555, 645], rentalRange: [585, 705],
    source: 'https://www.rome2rio.com/s/Brussels/Prague',
  },
];

export function curatedCity(id: string): CuratedCity {
  const city = CURATED_CITIES.find(c => c.id === id);
  if (!city) throw new Error(`Unknown curated city: ${id}`);
  return city;
}

/** The curated city a place refers to, matched by name and (when known) country. */
export function findCuratedCity(place?: Place | null): CuratedCity | null {
  if (!place) return null;
  const names = [place.cityName, place.name].map(v => v?.toLowerCase().trim()).filter(Boolean);
  return CURATED_CITIES.find(city =>
    city.names.some(n => names.includes(n)) && (!place.countryCode || place.countryCode === city.place.countryCode)) ?? null;
}

export const isCuratedCity = (id: string, place?: Place | null) => findCuratedCity(place)?.id === id;

/** Curated road facts between two places, in either direction. */
export function curatedRoute(from?: Place | null, to?: Place | null): CuratedRoute | null {
  const a = findCuratedCity(from)?.id, b = findCuratedCity(to)?.id;
  if (!a || !b) return null;
  return CURATED_ROUTES.find(r => (r.between[0] === a && r.between[1] === b) || (r.between[0] === b && r.between[1] === a)) ?? null;
}

/** Stable place id prefix for a city's curated venues, e.g. "prague-guide:". */
export const curatedPlaceIdPrefix = (cityId: string) => `${cityId}-guide:`;
export const isCuratedPlaceId = (placeId: string) => CURATED_CITIES.some(c => placeId.startsWith(curatedPlaceIdPrefix(c.id)));
