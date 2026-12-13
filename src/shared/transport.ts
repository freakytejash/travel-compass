export type TravelMode = 'flight' | 'train' | 'bus' | 'mixed' | 'car' | 'rental';
export interface TransportOption {
  id: string; mode: TravelMode; title: string; minutes: number; distanceKm: number | null;
  groupPrice: number | null; currency: string; priceBasis: string; details: string[];
  link: string; retrievedAt: string; estimated: boolean;
}
export interface CarCosts { fuelPer100Km: number; fuelPrice: number; tolls: number; parking: number; rentalTotal: number; }
export const MODE_LABEL: Record<TravelMode, string> = { flight: 'Flight', train: 'Train', bus: 'Bus / coach', mixed: 'Public transport (mixed or unspecified)', car: 'Drive your car', rental: 'Rental car' };

/** Compare the same journey, party and currency. Missing prices never become zero. */
export function rankTransport(options: TransportOption[], currency: string, priority: 'balanced' | 'cheapest' | 'fastest', valuePerHour = 10) {
  const usable = options.filter((o) => Number.isFinite(o.minutes) && o.minutes > 0);
  const priced = usable.filter((o) => o.currency === currency && o.groupPrice !== null && Number.isFinite(o.groupPrice) && o.groupPrice >= 0);
  const cost = (o: TransportOption) => o.groupPrice!;
  const cheapest = [...priced].sort((a,b) => cost(a)-cost(b) || a.minutes-b.minutes)[0];
  const fastest = [...usable].sort((a,b) => a.minutes-b.minutes)[0];
  const best = priority === 'fastest' ? fastest : priority === 'cheapest' ? cheapest : [...priced].sort((a,b) => cost(a)+a.minutes/60*valuePerHour - cost(b)-b.minutes/60*valuePerHour)[0];
  const incomplete = priced.length < usable.length || new Set(priced.map(o=>o.mode)).size < 2;
  const recommended = priority === 'fastest' ? best : incomplete ? undefined : best;
  return { recommendedId: recommended?.id ?? null, bestKnownId: best?.id ?? null, cheapestId: cheapest?.id ?? null, fastestId: fastest?.id ?? null,
    pricedCount: priced.length, totalCount: usable.length,
    explanation: priority === 'fastest' && fastest ? 'Shortest returned planning duration. This compares time, not price; flights include a 3-hour airport/transfer allowance.'
      : incomplete ? `${priced.length} of ${usable.length} returned options have comparable prices. No overall best-price recommendation yet. Add missing group fares or car costs; the lowest known quote may not be the cheapest way to travel.`
      : best ? priority === 'cheapest' ? 'Lowest returned group cost across the priced modes; includes estimates.' : `Best priced planning option using group cost + ${currency} ${valuePerHour} per travel hour. This time value is adjustable.`
      : 'No comparable prices yet. Check the operator links or enter driving costs.',
    incomplete };

}

export function drivingCost(distanceKm: number, costs: CarCosts): number {
  return Math.round((distanceKm / 100 * costs.fuelPer100Km * costs.fuelPrice + costs.tolls + costs.parking + costs.rentalTotal) * 100) / 100;
}
