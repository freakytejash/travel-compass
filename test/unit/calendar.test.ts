import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tripCalendar } from '../../src/server/domain/calendar.ts';
const event = { id: 'item1', title: '🥾 Coastal walk, lunch; café', startLocal: '2027-07-01T10:00:00', endLocal: '2027-07-01T12:00:00', why: 'Enjoy the coast\nBring water', uncertainty: '', venue: { name: 'Café', address: 'Street 1', mapsUrl: 'https://maps.google.com/' } };
test('calendar converts each stop timezone to UTC and includes stable IDs and an alarm per event', () => {
  const ics = tripCalendar('trip1', [{ date: '2027-07-01', timeZone: 'Europe/Brussels', items: [event] }, { date: '2027-07-01', timeZone: 'Atlantic/Canary', items: [{ ...event, id: 'item2' }] }], new Date('2027-01-01T00:00:00Z'));
  assert.ok(ics.includes('DTSTART:20270701T080000Z'));
  assert.ok(ics.includes('DTSTART:20270701T090000Z'));
  assert.ok(ics.includes('UID:trip1-item1@travel-compass'));
  assert.equal(ics.match(/BEGIN:VALARM/g)?.length, 2);
  assert.ok(ics.includes('TRIGGER:-PT15M'));
  assert.ok(ics.includes('walk\\, lunch\\; café'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
});
test('calendar folds UTF-8 lines without corrupting characters or allowing injected properties', () => {
  const title = '🥾'.repeat(100) + '\nATTENDEE:bad';
  const ics = tripCalendar('trip1', [{ date: '2027-07-01', timeZone: 'Europe/Brussels', items: [{ ...event, title }] }]);
  assert.ok(ics.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  assert.ok(ics.replaceAll('\r\n ', '').includes('SUMMARY:' + '🥾'.repeat(100) + '\\nATTENDEE:bad'));
  assert.ok(!ics.includes('\r\nATTENDEE:bad'));
});
