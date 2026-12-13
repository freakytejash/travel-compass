import type { Place } from './types.ts';

export const BRUSSELS: Place = {
  name: 'Brussels', cityName: 'Brussels', kind: 'city', lat: 50.85, lng: 4.35,
  countryCode: 'BE', timeZone: 'Europe/Brussels', airports: [{ iata: 'BRU', name: 'Brussels Airport', lat: 50.901, lng: 4.484, timeZone: 'Europe/Brussels' }], source: 'travel-compass-guide',
};
export const PRAGUE: Place = {
  name: 'Prague', cityName: 'Prague', kind: 'city', lat: 50.08, lng: 14.44,
  countryCode: 'CZ', timeZone: 'Europe/Prague', airports: [{ iata: 'PRG', name: 'Václav Havel Airport Prague', lat: 50.101, lng: 14.260, timeZone: 'Europe/Prague' }], source: 'travel-compass-guide',
};

function named(place: Place | null | undefined, names: string[], countryCode: string) {
  return !!place && names.some(name => [place.cityName, place.name].some(value => value?.toLowerCase().trim() === name))
    && (!place.countryCode || place.countryCode === countryCode);
}

export const isPrague = (place?: Place | null) => named(place, ['prague', 'praha'], 'CZ');
export const isBrussels = (place?: Place | null) => named(place, ['brussels', 'bruxelles', 'brussel'], 'BE');
export const isBrusselsPrague = (from?: Place | null, to?: Place | null) =>
  isBrussels(from) && isPrague(to) || isPrague(from) && isBrussels(to);

export const PRAGUE_ROAD = {
  distanceKm: 863,
  driveMinutes: 600,
  pickupMinutes: 45,
  returnsMinutes: 30,
  driveRange: [555, 645],
  rentalRange: [585, 705],
  source: 'https://www.rome2rio.com/s/Brussels/Prague',
};

export const BRUSSELS_PICKUPS = [
  { id: 'midi', label: 'Brussels-Midi station', maps: 'Bruxelles-Midi, Place Victor Horta, Brussels', source: 'https://www.sixt.com/car-rental/belgium/brussels/' },
  { id: 'airport', label: 'Brussels Airport (Zaventem)', maps: 'Brussels Airport Car Rental, Zaventem', source: 'https://www.brusselsairport.be/en/passenger/mobility/car-rental' },
  { id: 'city', label: 'Brussels city centre', maps: 'Brussels, Belgium', source: 'https://www.sixt.com/car-rental/belgium/brussels/' },
] as const;

export type BrusselsPickup = typeof BRUSSELS_PICKUPS[number]['id'];
export function mapDirections(from: string, to: string, mode: 'driving' | 'transit') {
  return 'https://www.google.com/maps/dir/?' + new URLSearchParams({ api: '1', origin: from, destination: to, travelmode: mode });
}

export function pragueSampleDates(now = new Date()) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Brussels' }).format(now);
  const shift = (date: string, days: number) => new Date(Date.parse(date + 'T12:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
  const start = today < '2026-12-17' ? '2026-12-17' : shift(today, 3);
  return { start, end: shift(start, 3) };
}
