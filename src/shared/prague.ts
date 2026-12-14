import type { Place } from './types.ts';
import { curatedCity, curatedRoute, isCuratedCity, CURATED_ROUTES } from './curatedGuides.ts';

// Thin compatibility layer. The data itself lives in curatedGuides.ts.
export const BRUSSELS: Place = curatedCity('brussels').place;
export const PRAGUE: Place = curatedCity('prague').place;

export const isPrague = (place?: Place | null) => isCuratedCity('prague', place);
export const isBrussels = (place?: Place | null) => isCuratedCity('brussels', place);
export const isBrusselsPrague = (from?: Place | null, to?: Place | null) =>
  curatedRoute(from, to) === PRAGUE_ROAD;

export const PRAGUE_ROAD = CURATED_ROUTES.find(r => r.between.includes('brussels') && r.between.includes('prague'))!;

export const BRUSSELS_PICKUPS = curatedCity('brussels').pickups!;

export type BrusselsPickup = string;
export function mapDirections(from: string, to: string, mode: 'driving' | 'transit') {
  return 'https://www.google.com/maps/dir/?' + new URLSearchParams({ api: '1', origin: from, destination: to, travelmode: mode });
}

export function pragueSampleDates(now = new Date()) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Brussels' }).format(now);
  const shift = (date: string, days: number) => new Date(Date.parse(date + 'T12:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
  const start = today < '2026-12-17' ? '2026-12-17' : shift(today, 3);
  return { start, end: shift(start, 3) };
}
