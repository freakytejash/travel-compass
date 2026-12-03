import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normaliseDirections, normaliseTransportFlights, SerpTransport, type TransportRequest } from '../../src/server/integrations/transport.ts';
import { rankTransport, drivingCost, type TransportOption } from '../../src/shared/transport.ts';
import { setFetch } from '../../src/server/integrations/http.ts';
import { PLACES } from '../helpers/mocks.ts';
const req:TransportRequest={from:PLACES.BRU,to:PLACES.BCN,date:'2027-03-10',time:'09:00',adults:2,currency:'EUR'};
const at='2027-02-01T09:00:00Z';
const bus={travel_mode:'Transit',duration:3600,distance:25000,cost:12,currency:'EUR',trips:[{travel_mode:'Transit',title:'Coach 1',icon:'https://maps.gstatic.com/bus2.svg',start_stop:{name:'A'},end_stop:{name:'B'}}]};
test('transit uses actual vehicle evidence, scales standard adult fare, and never invents missing prices',()=>{
 const o=normaliseDirections({directions:[bus]},req,'train',at)[0];
 assert.equal(o.mode,'bus','rail preference must not label a returned bus as a train');assert.equal(o.groupPrice,24);assert.equal(o.estimated,true);
 assert.equal(normaliseDirections({directions:[{...bus,cost:undefined}]},req,'bus',at)[0].groupPrice,null);
 const mixed={...bus,trips:[...bus.trips,{travel_mode:'Transit',icon:'https://maps.gstatic.com/train.svg'}]};
 assert.equal(normaliseDirections({directions:[mixed]},req,'train',at)[0].mode,'mixed');
 assert.equal(normaliseDirections({directions:[{...bus,duration:-1}]},req,'bus',at).length,0);
});
test('driving needs a road route and explicit cost assumptions; charges are per vehicle',()=>{
 const r={directions:[{travel_mode:'Driving',duration:7200,distance:200000}]};
 assert.equal(normaliseDirections(r,req,'car',at)[0].groupPrice,null);
 const costs={fuelPer100Km:6,fuelPrice:2,tolls:10,parking:5,rentalTotal:40};
 assert.equal(drivingCost(200,costs),79);
 assert.equal(normaliseDirections(r,{...req,carCosts:costs},'car',at)[0].groupPrice,79);
});
test('one-way flights preserve group quotes and add airport allowance without leaking unsafe URLs',()=>{
 const [o]=normaliseTransportFlights({best_flights:[{price:100,total_duration:90,flights:[]}],search_metadata:{google_flights_url:'https://example.com/?api_key=SECRET'}},req,at);
 assert.equal(o.groupPrice,100);assert.equal(o.minutes,270);assert.ok(!o.link.includes('SECRET'));
 assert.equal(o.estimated,false);
});
test('ranking excludes missing prices and currency mismatches; fastest remains available',()=>{
 const base=normaliseDirections({directions:[bus]},req,'bus',at)[0];
 const options:TransportOption[]=[{...base,id:'unknown',minutes:10,groupPrice:null},{...base,id:'cheap',minutes:60,groupPrice:20},{...base,id:'fast',minutes:20,groupPrice:30},{...base,id:'foreign',currency:'USD',groupPrice:1}];
 assert.equal(rankTransport(options,'EUR','cheapest').recommendedId,null);
 assert.equal(rankTransport(options,'EUR','fastest').recommendedId,'unknown');
 assert.equal(rankTransport(options,'EUR','balanced',30).bestKnownId,'fast');
 assert.equal(rankTransport(options,'EUR','balanced').incomplete,true);
});
test('mode searches request the actual date/time and respect the allowance before each call',async()=>{
 const urls:URL[]=[];let quota=0;
 setFetch(async(input)=>{const u=new URL(String(input));urls.push(u);return new Response(JSON.stringify(u.searchParams.get('engine')==='google_flights'?{best_flights:[{price:120,total_duration:100}]}:{directions:u.searchParams.get('travel_mode')==='0'?[{travel_mode:'Driving',duration:7200,distance:100000}]:[bus]}),{status:200});});
 try{
 const r=await new SerpTransport('TEST_KEY',async()=>{quota++;}).search(req,'customer');
 assert.equal(quota,4);assert.equal(urls.length,4);assert.equal(r.checks.length,4);
 assert.equal(urls[0].searchParams.get('prefer'),'train');assert.equal(urls[1].searchParams.get('prefer'),'bus');
 assert.equal(urls[3].searchParams.get('type'),'2');assert.equal(urls[3].searchParams.get('outbound_date'),req.date);
 assert.ok(urls[0].searchParams.get('time')?.startsWith('depart_at:'));assert.ok(!JSON.stringify(r).includes('TEST_KEY'));
 }finally{setFetch((...args)=>fetch(...args));}
});

test('a priced flight cannot become the overall suggestion while ground fares are missing',()=>{
 const base=normaliseDirections({directions:[bus]},req,'bus',at)[0];
 const options=[{...base,id:'flight',mode:'flight' as const,minutes:1265,groupPrice:1435},{...base,id:'train',mode:'train' as const,minutes:259,groupPrice:null},{...base,id:'car',mode:'car' as const,minutes:290,groupPrice:null}];
 const r=rankTransport(options,'EUR','balanced');assert.equal(r.recommendedId,null);assert.equal(r.cheapestId,'flight');assert.equal(r.pricedCount,1);assert.equal(r.totalCount,3);assert.match(r.explanation,/No overall best-price recommendation/);
 const complete=rankTransport(options.map(o=>({...o,groupPrice:o.id==='car'?100:o.id==='train'?150:o.groupPrice})),'EUR','balanced');assert.equal(complete.recommendedId,'car');assert.equal(complete.incomplete,false);
});
test('a single quoted mode does not imply it is the best way to travel',()=>{
 const base=normaliseDirections({directions:[bus]},req,'bus',at)[0];assert.equal(rankTransport([base],'EUR','balanced').recommendedId,null);assert.equal(rankTransport([base],'EUR','fastest').recommendedId,base.id);
});
test('train headings describe the whole journey, with walking legs kept in route details',()=>{
 const rail={...bus,trips:[{travel_mode:'Walking',title:'Walk · 7 min'},{travel_mode:'Transit',title:'ICE 123',icon:'train.svg',start_stop:{name:'Brussels'},end_stop:{name:'Strasbourg'}}]};
 const o=normaliseDirections({directions:[rail]},req,'train',at)[0];assert.equal(o.title,'Train journey · ICE 123');assert.ok(o.details[0].includes('Walk'));assert.equal(o.minutes,60);
});
