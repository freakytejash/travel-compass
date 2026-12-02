import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness, signUp, type Harness, type Client } from '../helpers/harness.ts';
import { PLACES } from '../helpers/mocks.ts';
import { setFetch } from '../../src/server/integrations/http.ts';
let h:Harness,c:Client,tripId:string,calls=0;
before(async()=>{
 setFetch(async(input)=>{const u=new URL(String(input));calls++;return new Response(JSON.stringify(u.searchParams.get('engine')==='google_flights'?{best_flights:[{price:100,total_duration:120}]}:{directions:[u.searchParams.get('travel_mode')==='0'?{travel_mode:'Driving',duration:7200,distance:100000}:{travel_mode:'Transit',duration:9000,cost:20,currency:'EUR',trips:[{travel_mode:'Transit',title:'Rail 1',icon:'https://maps.gstatic.com/train.svg'}]}]}),{status:200});});
 h=await startHarness({SERPAPI_API_KEY:'SIM_KEY'});c=await signUp(h,'transport@example.com');
 tripId=(await c.post('/api/trips',{origin:PLACES.BRU,startDate:'2027-03-10',endDate:'2027-03-15',adults:2,stops:[{place:PLACES.BCN,arriveDate:'2027-03-10',departDate:'2027-03-12'},{place:PLACES.LIS,arriveDate:'2027-03-12',departDate:'2027-03-15'}]})).body.id;
});
after(async()=>{setFetch((...a)=>fetch(...a));await h.close();});
test('all journey legs are shown, comparison is cached, changes invalidate it and ownership is enforced',async()=>{
 const legs=await c.get(`/api/trips/${tripId}/transport`);assert.equal(legs.status,200);assert.equal(legs.body.legs.length,3);assert.equal(calls,0,'opening the tab must not spend allowance');
 const r=await c.post(`/api/trips/${tripId}/transport`,{legIndex:0,time:'09:00'});assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(calls,4);assert.equal(r.body.cached,false);
 assert.ok(r.body.options.some((o:any)=>o.mode==='flight'));assert.ok(r.body.options.some((o:any)=>o.mode==='car'));
 assert.equal((await c.post(`/api/trips/${tripId}/transport`,{legIndex:0,time:'09:00'})).body.cached,true);assert.equal(calls,4);
 const trip=(await c.get(`/api/trips/${tripId}`)).body.trip;await c.patch(`/api/trips/${tripId}`,{version:trip.version,changes:{adults:3}});
 assert.equal((await c.post(`/api/trips/${tripId}/transport`,{legIndex:0,time:'09:00'})).body.cached,false);assert.equal(calls,8);
 const other=await signUp(h,'transport-other@example.com');assert.equal((await other.post(`/api/trips/${tripId}/transport`,{legIndex:0,time:'09:00'})).status,404);assert.equal(calls,8);
 assert.equal((await h.client().get(`/api/trips/${tripId}/transport`)).status,401);
 assert.equal((await c.post(`/api/trips/${tripId}/transport`,{legIndex:30,time:'09:00'})).status,400);
});
