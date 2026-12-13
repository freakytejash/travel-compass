import { isBrusselsPrague, PRAGUE_ROAD } from './prague.ts';
import type { Place } from './types.ts';

export const JOURNEY_MODES = ['auto', 'car', 'rental', 'train', 'bus', 'flight'] as const;
export type JourneyMode = typeof JOURNEY_MODES[number];
export interface JourneyPreferences { mode: JourneyMode; departTime: string; returnTime: string; }
export const DEFAULT_JOURNEY: JourneyPreferences = { mode: 'auto', departTime: '08:00', returnTime: '16:00' };

export function tripAdvice(trip: { origin: Place | null; adults: number }, stops: { place: Place }[], preference: JourneyPreferences = DEFAULT_JOURNEY, selectedFlight = false) {
  const dest = stops[0]?.place;
  const origin = trip.origin;
  let km: number | null = null;
  if (dest && origin) {
    const r = Math.PI / 180;
    const a = Math.sin((dest.lat - origin.lat) * r / 2) ** 2 + Math.cos(origin.lat * r) * Math.cos(dest.lat * r) * Math.sin((dest.lng - origin.lng) * r / 2) ** 2;
    km = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  const central = (p: Place) => ['BE', 'NL', 'LU', 'FR', 'DE', 'CH', 'AT', 'CZ', 'PL', 'SK'].includes(p.countryCode ?? '') && p.lat >= 45 && p.lat <= 55 && p.lng >= -2 && p.lng <= 20;
  const regional = !!dest && !!origin && central(dest) && central(origin) && km !== null && km < 650;
  const mode: JourneyMode = preference.mode !== 'auto' ? preference.mode : selectedFlight ? 'flight' : regional ? (trip.adults >= 3 ? 'car' : 'train') : 'auto';
  const provisional = preference.mode === 'auto' && !selectedFlight;
  const title = mode === 'rental' ? 'Rental-car plan' : mode === 'car' ? (provisional ? 'Car is a strong option for this group' : 'Drive your car')
    : mode === 'train' ? 'Compare rail for this regional journey' : mode === 'flight' ? 'Plan around your flight'
    : mode === 'bus' ? 'Plan around coach travel' : 'Compare transport before choosing';
  const reason = mode === 'rental' ? 'Your itinerary allows extra time to collect the rental. Check cross-border permission, mileage, insurance and the full rental quote.'
    : mode === 'car' && !regional ? 'You selected car travel. Confirm a drivable route, ferry needs, pickup access and complete group cost before relying on timing.'
    : mode === 'car' ? `${trip.adults} travellers can share one vehicle on this regional journey. Compare the full fuel, toll and parking total against rail to determine the cheapest option.`
    : mode === 'train' ? 'City-centre rail can avoid airport transfers and destination parking. Check dated fares and timetables.'
    : 'Use actual schedules and complete group prices to choose your transport.';
  const drive = isBrusselsPrague(origin, dest) ? PRAGUE_ROAD.driveMinutes : km === null ? null : Math.ceil(km * 1.3 / 75 * 60 + 45);
  const estimatedDriveMinutes = drive === null ? null : drive + (mode === 'rental' ? PRAGUE_ROAD.pickupMinutes : 0);
  return { mode, title, reason, provisional, distanceKm: km === null ? null : Math.round(km), estimatedDriveMinutes, note: 'Initial advice uses geography and party size. Check routes, traffic, driving eligibility, insurance and cross-border rules.' };
}
