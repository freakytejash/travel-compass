import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { sourceFreshness } from '../../src/shared/sourceFreshness.ts';
import { pragueMarketContext } from '../../src/server/services/pragueGuide.ts';
import { PRAGUE } from '../../src/shared/prague.ts';
import { parseOfficialPragueEvents } from '../../src/server/services/pragueRefresh.ts';
import { approvedPartner } from '../../src/server/services/launch.ts';
import { verifyStripeSignature } from '../../src/server/services/commerce.ts';

test('curated and legacy Prague sources never become live and expired events stop being scheduled',()=>{
  const source={url:'https://prague.eu/en/christmas-markets/',title:'Prague',provider:'official_event',retrievedAt:'2026-12-10T00:00:00Z'};
  assert(sourceFreshness(source,new Date('2026-12-13')).curated);
  assert.match(sourceFreshness(source,new Date('2026-12-18')).label,/recheck required/);
  assert.equal(pragueMarketContext(PRAGUE,'2026-12-23','2026-12-25',new Date('2026-12-22'))?.events.length,0);
  assert.equal(pragueMarketContext(PRAGUE,'2026-12-23','2026-12-25',new Date('2026-12-15'))?.events.length,3);
  assert(sourceFreshness({...source,retrievedAt:'invalid'},new Date()).expired);
});
test('official Prague refresh requires named structured Event dates overlapping exact travel dates',()=>{
 const html=(body:any)=>`<script type="application/ld+json">${JSON.stringify(body)}</script>`;
 const event={'@type':'Event',name:'Old Town Square Christmas Market',startDate:'2026-11-28',endDate:'2027-01-06'};
 assert.equal(parseOfficialPragueEvents(html(event),'2026-12-23','2026-12-25',new Date())?.events.length,1);
 assert.equal(parseOfficialPragueEvents(html({...event,startDate:'2025-11-28',endDate:'2026-01-06'}),'2026-12-23','2026-12-25',new Date()),null);
 assert.equal(parseOfficialPragueEvents('Prague 2026 market dates 28 November 2026','2026-12-23','2026-12-25',new Date()),null);
 assert.equal(parseOfficialPragueEvents(html({...event,name:'Other event'}),'2026-12-23','2026-12-25',new Date()),null);
});
test('partner redirect configuration rejects lookalikes, credentials and insecure URLs',()=>{
 assert.equal(approvedPartner('https://www.booking.com/?aid=123','booking'),'https://www.booking.com/?aid=123');
 for(const url of ['https://booking.com.evil.example','http://booking.com','https://user:pass@booking.com','javascript:alert(1)'])assert.equal(approvedPartner(url,'booking'),null);
});
test('Stripe signatures require original body, matching signature and recent timestamp',()=>{
 const now=new Date('2026-12-13T10:00:00Z'),time=Math.floor(now.getTime()/1000),body=Buffer.from('{"id":"evt_test"}'),secret='test-only-webhook';
 const sig=crypto.createHmac('sha256',secret).update(time+'.').update(body).digest('hex');
 assert(verifyStripeSignature(body,`t=${time},v1=${sig}`,secret,now));
 assert(!verifyStripeSignature(Buffer.from('{}'),`t=${time},v1=${sig}`,secret,now));
 assert(!verifyStripeSignature(body,`t=${time},v1=${sig}`,secret,new Date(now.getTime()+301000)));
});

test('commercial geocoding uses licensed endpoint and blocks the free fallback without permission',async()=>{
 const {FreeGeo,configureOpenMeteoTz,openMeteoTz}=await import('../../src/server/integrations/freegeo.ts');
 const {setFetch}=await import('../../src/server/integrations/http.ts');
 const calls:URL[]=[];
 setFetch(async input=>{const url=new URL(String(input));calls.push(url);return new Response(JSON.stringify(url.hostname.includes('photon')?{features:[]}:url.pathname.includes('forecast')?{timezone:'Europe/Paris'}:{results:[{name:'Paris',latitude:48.85,longitude:2.35,country_code:'FR',feature_code:'PPLC',timezone:'Europe/Paris'}]}));});
 try{
   const options={airportsUrl:'https://airports.example',photonUrl:'https://photon.example',dataDir:'unused',airports:[],tzLookup:async()=> 'Europe/Paris'};
   await new FreeGeo({...options,openMeteoApiKey:'fixture-license',openMeteoAllowFree:false}).searchPlaces('Paris');
   assert(calls.some(u=>u.hostname==='customer-geocoding-api.open-meteo.com'&&u.searchParams.get('apikey')==='fixture-license'));
   calls.length=0;await new FreeGeo({...options,openMeteoAllowFree:false}).searchPlaces('Paris');assert(!calls.some(u=>u.hostname.includes('open-meteo')));
   configureOpenMeteoTz(undefined,false);await assert.rejects(()=>openMeteoTz(48.85,2.35));
   configureOpenMeteoTz('fixture-license',false);assert.equal(await openMeteoTz(48.85,2.35),'Europe/Paris');
   assert(calls.some(u=>u.hostname==='customer-api.open-meteo.com'));
 }finally{configureOpenMeteoTz();setFetch((...args)=>fetch(...args));}
});
