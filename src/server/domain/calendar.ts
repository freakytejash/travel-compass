import { fromLocal } from './time.ts';

interface CalendarItem {
  id?: string; title: string; startLocal: string; endLocal: string; why: string; uncertainty: string;
  venue: { name: string; address: string; mapsUrl: string } | null;
}
const escapeText = (s: string) => s.replaceAll('\\', '\\\\').replace(/\r?\n/g, '\\n').replaceAll(';', '\\;').replaceAll(',', '\\,');
const utc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

/** RFC 5545 lines are folded at 75 UTF-8 octets without splitting a code point. */
function fold(line: string): string {
  const parts: string[] = []; let part = ''; let bytes = 0;
  for (const char of line) {
    const n = Buffer.byteLength(char);
    if (bytes + n > 75) { parts.push(part); part = ' '; bytes = 1; }
    part += char; bytes += n;
  }
  parts.push(part); return parts.join('\r\n');
}

export function tripCalendar(tripId: string, days: { date: string; timeZone: string; items: CalendarItem[] }[], now = new Date()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Travel Compass//Itinerary//EN', 'CALSCALE:GREGORIAN'];
  for (const day of days) for (const [i, it] of day.items.entries()) {
    const start = fromLocal(it.startLocal, day.timeZone); const end = fromLocal(it.endLocal, day.timeZone);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) continue;
    lines.push('BEGIN:VEVENT', `UID:${escapeText(`${tripId}-${it.id ?? `${day.date}-${i}`}@travel-compass`)}`, `DTSTAMP:${utc(now)}`, `DTSTART:${utc(start)}`, `DTEND:${utc(end)}`, `SUMMARY:${escapeText(it.title)}`,
      `DESCRIPTION:${escapeText([it.why, it.uncertainty, it.venue?.mapsUrl, `Times planned in ${day.timeZone}. Recheck current opening hours and bookings.`].filter(Boolean).join('\n'))}`);
    if (it.venue) lines.push(`LOCATION:${escapeText(`${it.venue.name}, ${it.venue.address}`)}`);
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT15M', `DESCRIPTION:${escapeText(it.title)}`, 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
