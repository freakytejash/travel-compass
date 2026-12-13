import { BRUSSELS, PRAGUE, mapDirections, pragueSampleDates } from '../../src/shared/prague.ts';
import { pragueGuide, pragueGuideSource, pragueMarketContext } from '../../src/server/services/pragueGuide.ts';
import { weatherUnsuitable } from '../../src/server/domain/itinerary.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tripAdvice,DEFAULT_JOURNEY} from '../../src/shared/tripAdvice.ts';
import {parseStrasbourgSeason,seasonalDayNote,seasonalTheme} from '../../src/server/services/seasonal.ts';
import {rentalPickups} from '../../src/server/services/rentalPickups.ts';
import {PLACES} from '../helpers/mocks.ts';
const sx={...PLACES.BCN,name:'Strasbourg',cityName:'Strasbourg',lat:48.58,lng:7.75,countryCode:'FR'};
test('regional group advice considers car without pretending to have the cheapest quote',()=>{
 const a=tripAdvice({origin:PLACES.BRU,adults:3},[{place:sx}]);assert.equal(a.mode,'car');assert.ok(a.provisional);assert.match(a.reason,/Compare the full fuel, toll and parking total against rail/);assert.ok(a.estimatedDriveMinutes!>180);
 assert.equal(tripAdvice({origin:PLACES.BRU,adults:1},[{place:sx}]).mode,'train');
 assert.equal(tripAdvice({origin:PLACES.BRU,adults:3},[{place:sx}],{...DEFAULT_JOURNEY,mode:'flight'}).mode,'flight');
 assert.equal(tripAdvice({origin:PLACES.BRU,adults:3},[{place:sx}],DEFAULT_JOURNEY,true).mode,'flight');
 assert.equal(tripAdvice({origin:PLACES.BRU,adults:3},[{place:{...sx,countryCode:'US',lat:40,lng:-74}}]).mode,'auto');
});
test('seasonal dates require the exact trip year and explicit Christmas closure evidence',()=>{
 const text='Le marché se déroule du vendredi 27 novembre au jeudi 24 décembre 2026. Jeudi 24 décembre de 11h30 à 18h00. Aucun chalet n’est ouvert le 25 décembre.';
 assert.deepEqual(parseStrasbourgSeason(text,2026),{marketStart:'2026-11-27',marketEnd:'2026-12-24'});
 assert.equal(parseStrasbourgSeason(text,2027),null);assert.equal(parseStrasbourgSeason(text.replace('18h00','20h00'),2026),null);
 const context={theme:'Christmas',verified:true,notes:[],sourceUrl:'https://example.test',retrievedAt:'2026-12-02',marketStart:'2026-11-27',marketEnd:'2026-12-24'};
 assert.match(seasonalDayNote(context,'2026-12-25'),/closed today/);assert.match(seasonalDayNote(context,'2026-12-24'),/18:00/);assert.match(seasonalTheme('2027-04-01'),/Spring/);assert.match(seasonalTheme('2026-12-23',-34),/summer/);assert.match(seasonalTheme('2026-07-01',0),/Local festivals/);
});
test('rental branch results require real coordinates, nearby address and rental category; no prices invented',()=>{
 const origin=PLACES.BRU;const valid={title:'Test car hire',type:'Car rental agency',address:'1 Example Street',gps_coordinates:{latitude:origin.lat+0.01,longitude:origin.lng},rating:4.2,website:'https://example.test?api_key=SECRET'};
 const rows=rentalPickups({local_results:[valid,{...valid,type:'Restaurant',title:'Wrong category'},{...valid,gps_coordinates:{latitude:0,longitude:0}},{...valid,address:''}]},origin);
 assert.equal(rows.length,1);assert.equal(rows[0].website,null);assert.equal(rows[0].rating,4.2);assert.ok(!('price' in rows[0]));assert.ok(!JSON.stringify(rows).includes('SECRET'));
});

test('historical climate does not cancel an outdoor event as if it were a live forecast',()=>{
 const candidate={outdoor:true,kind:'activity'} as any;
 const weather={kind:'climate',precipitationProbability:80,windMaxKmh:20,tempMaxC:5} as any;
 assert.equal(weatherUnsuitable(candidate,weather),null);
 assert.match(weatherUnsuitable(candidate,{...weather,kind:'forecast'})!,/Forecast/);
});

test('Prague rental advice includes collection time and a valid driving link', () => {
  const route = { origin: BRUSSELS, adults: 2 };
  const stops = [{ place: PRAGUE }];
  const drive = tripAdvice(route, stops, { ...DEFAULT_JOURNEY, mode: 'car' });
  const rental = tripAdvice(route, stops, { ...DEFAULT_JOURNEY, mode: 'rental' });
  assert.equal(drive.estimatedDriveMinutes, 600);
  assert.equal(rental.estimatedDriveMinutes, 645);
  assert.equal(rental.mode, 'rental');
  const map = new URL(mapDirections('Brussels-Midi', 'Prague', 'driving'));
  assert.equal(map.searchParams.get('origin'), 'Brussels-Midi');
  assert.equal(map.searchParams.get('travelmode'), 'driving');
  assert.deepEqual(pragueSampleDates(new Date('2026-12-10T18:00:00Z')), { start: '2026-12-17', end: '2026-12-20' });
});

test('Prague market date boundaries and vegetarian venue sources', () => {
  const lateDecember = pragueMarketContext(PRAGUE, '2026-12-25', '2027-01-03', new Date('2026-12-13T00:00:00Z'));
  assert.deepEqual(lateDecember?.events.map(event => event.id), ['old-town', 'wenceslas']);
  assert.equal(pragueMarketContext(PRAGUE, '2027-01-07', '2027-01-09'), null);
  assert.equal(pragueMarketContext(PRAGUE, '2027-07-14', '2027-07-17'), null);
  assert.equal(pragueMarketContext(BRUSSELS, '2026-12-17', '2026-12-20'), null);
  const restaurants = pragueGuide(PRAGUE,new Date('2026-12-13')).dining;
  assert(restaurants.some(restaurant => restaurant.name === 'Maitrea' && restaurant.servesVegetarianFood));
  assert(restaurants.every(restaurant => pragueGuideSource(restaurant)?.provider === 'curated_venue'));
});
