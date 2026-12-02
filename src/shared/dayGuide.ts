import type { ItineraryItem } from './types.ts';

/** Use researched coordinates, never a guessed place or an AI-generated URL. */
export function dayRoutes(items: ItineraryItem[]): string[] {
  const stops = items.flatMap((it) => {
    const v = it.venue;
    return v && Number.isFinite(v.lat) && Number.isFinite(v.lng) && Math.abs(v.lat) <= 90 && Math.abs(v.lng) <= 180 ? [`${v.lat},${v.lng}`] : [];
  }).filter((p, i, all) => i === 0 || p !== all[i - 1]);
  const links: string[] = [];
  // Three waypoints per link also works in mobile browsers. Adjacent legs overlap.
  for (let i = 0; i < stops.length - 1; i += 4) {
    const part = stops.slice(i, i + 5);
    const q = new URLSearchParams({ api: '1', origin: part[0], destination: part[part.length - 1] });
    if (part.length > 2) q.set('waypoints', part.slice(1, -1).join('|'));
    links.push(`https://www.google.com/maps/dir/?${q}`);
  }
  return links;
}

export function carryList(items: ItineraryItem[], rainProbability?: number | null): string[] {
  const list = ['Water bottle', 'Phone, offline maps and power bank', 'Booking confirmations and ID'];
  if (items.some((it) => it.kind === 'hike')) list.push('Trail shoes, sun protection and a warm layer', 'Check trail access, permits and weather before setting off');
  if ((rainProbability ?? 0) >= 40) list.push('Rain jacket');
  if (items.some((it) => it.bookingRequired === 'yes' || it.bookingRequired === 'recommended')) list.push('Confirm tickets, entry times and cancellation terms');
  return list;
}

/** Prices remain source text: do not infer currency, party size or numeric totals. */
export function dayCosts(items: ItineraryItem[]): { name: string; text: string; estimated: boolean }[] {
  return items.filter((it) => it.venue?.price?.text).map((it) => ({ name: it.venue!.name, text: it.venue!.price!.text, estimated: it.venue!.price!.provenance === 'estimate' }));
}

function csvCell(value: string): string {
  // Prevent spreadsheet formula execution even when malicious source text is quoted.
  const safe = /^[\s]*[=+@-]/.test(value) && !/^-?\d+(\.\d+)?$/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function myMapsCsv(days: { date: string; items: ItineraryItem[] }[]): string {
  const rows = [['Day', 'Time', 'Name', 'Address', 'Latitude', 'Longitude', 'Notes']];
  for (const day of days) for (const it of day.items) {
    if (!it.venue) continue;
    rows.push([day.date, it.startLocal.slice(11, 16), it.venue.name, it.venue.address, String(it.venue.lat), String(it.venue.lng), [it.title, it.why, it.venue.price?.text, it.uncertainty].filter(Boolean).join(' · ')]);
  }
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
