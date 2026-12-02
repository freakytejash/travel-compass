export type TravelMode = 'flight' | 'train' | 'bus' | 'mixed' | 'car';
export interface TransportOption {
  id: string; mode: TravelMode; title: string; minutes: number; distanceKm: number | null;
  groupPrice: number | null; currency: string; priceBasis: string; details: string[];
  link: string; retrievedAt: string; estimated: boolean;
}
export interface CarCosts { fuelPer100Km: number; fuelPrice: number; tolls: number; parking: number; rentalTotal: number; }
export const MODE_LABEL: Record<TravelMode, string> = { flight: 'Flight', train: 'Train', bus: 'Bus / coach', mixed: 'Public transport (mixed or unspecified)', car: 'Car / rental car' };

/** Compare the same journey, party and currency. Missing prices never become zero. */
export function rankTransport(options: TransportOption[], currency: string, priority: 'balanced' | 'cheapest' | 'fastest', valuePerHour = 10) {
  const usable = options.filter((o) => Number.isFinite(o.minutes) && o.minutes > 0);
  const priced = usable.filter((o) => o.currency === currency && o.groupPrice !== null && Number.isFinite(o.groupPrice) && o.groupPrice >= 0);
  const cost = (o: TransportOption) => o.groupPrice!;
  const cheapest = [...priced].sort((a,b) => cost(a)-cost(b) || a.minutes-b.minutes)[0];
  const fastest = [...usable].sort((a,b) => a.minutes-b.minutes)[0];
  const best = priority === 'fastest' ? fastest : priority === 'cheapest' ? cheapest : [...priced].sort((a,b) => cost(a)+a.minutes/60*valuePerHour - cost(b)-b.minutes/60*valuePerHour)[0];
  return { recommendedId: best?.id ?? null, cheapestId: cheapest?.id ?? null, fastestId: fastest?.id ?? null,
    explanation: best ? priority === 'fastest' ? 'Shortest returned planning duration. Flight times include a 3-hour airport/transfer allowance.' : priority === 'cheapest' ? 'Lowest returned group cost among priced options in your currency; includes estimates.' : `Best priced planning option using group cost + ${currency} ${valuePerHour} per travel hour. This time value is adjustable.` : 'No comparable prices yet. Check the operator links or enter driving costs.',
    incomplete: priced.length < usable.length };
}

export function drivingCost(distanceKm: number, costs: CarCosts): number {
  return Math.round((distanceKm / 100 * costs.fuelPer100Km * costs.fuelPrice + costs.tolls + costs.parking + costs.rentalTotal) * 100) / 100;
}
