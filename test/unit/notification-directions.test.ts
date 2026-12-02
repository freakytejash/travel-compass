import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notificationDirections, renderTemplate } from '../../src/server/services/notifications.ts';
test('Maps URLs are complete and survive long pre-trip schedules in free notification messages',()=>{
 const dirs=notificationDirections([{venue:{lat:28,lng:-16}},{venue:{lat:28.1,lng:-16.1}}],'https://app.example','trip-id');
 const url=dirs.split(' · ')[0].replace('Google Maps directions: ','');
 assert.equal(new URL(url).searchParams.get('origin'),'28,-16');
 const p=['Name','Trip',...Array(9).fill('Long details '.repeat(60)),dirs];
 const text=renderTemplate('pretrip_briefing',p,'callmebot');
 assert.ok(text.includes(url));assert.ok(text.length<=3500);assert.ok(text.indexOf(url)<text.indexOf('Flight:'));
 assert.ok(notificationDirections([],'https://app.example','trip-id').includes('Full plan:'));
});
