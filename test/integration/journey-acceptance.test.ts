// Full application flows with a disposable DB and synthetic provider responses, never real bookings/messages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness, signUp } from '../helpers/harness.ts';
import { PLACES } from '../helpers/mocks.ts';
import { buildPretripParams } from '../../src/server/services/notifications.ts';
import { setFetch } from '../../src/server/integrations/http.ts';

for(const mode of ['rental','train','flight'] as const) test(`complete journey acceptance: ${mode}, stays, itinerary, handoff, finalization and Maps reminders`,async()=>{
  const messages:string[]=[];
  const h=await startHarness({COMMERCIAL_MODE:'false',COMMERCE_ENABLED:'false',SERPAPI_API_KEY:'SIM_KEY'},()=>({telegram:{configured:()=>true,botUsername:()=> 'synthetic_bot',sendText:async(_to:string,text:string)=>{messages.push(text);return {messageId:'sim-'+messages.length};}}}));
  setFetch(async input=>{const u=new URL(String(input));assert.equal(u.hostname,'serpapi.com');return new Response(JSON.stringify(u.searchParams.get('engine')==='google_flights'?{best_flights:[]}:{directions:[u.searchParams.get('travel_mode')==='0'?{travel_mode:'Driving',duration:14400,distance:310000}:{travel_mode:'Transit',duration:6000,cost:35,currency:'EUR',trips:[{travel_mode:'Transit',title:'Synthetic train service',icon:'https://maps.gstatic.com/train.svg'}]}]}));});
  try {
    const c=await signUp(h,`${mode}-acceptance@example.com`);
    const me=(await c.get('/api/session')).body.user;
    await c.put('/api/profile',{diet:'vegetarian',timeZone:'Europe/Brussels',currency:'EUR',homePlace:PLACES.BRU});
    const paris={...PLACES.BCN,name:'Paris',cityName:'Paris',countryCode:'FR',lat:48.8566,lng:2.3522,timeZone:'Europe/Paris'};
    const stops=mode==='flight'?[{place:PLACES.BCN,arriveDate:'2027-03-10',departDate:'2027-03-13'},{place:PLACES.LIS,arriveDate:'2027-03-13',departDate:'2027-03-16'}]:[{place:paris,arriveDate:'2027-03-10',departDate:'2027-03-13'}];
    const id=(await c.post('/api/trips',{title:`Acceptance ${mode}`,origin:PLACES.BRU,adults:mode==='rental'?3:2,startDate:'2027-03-10',endDate:stops.at(-1)!.departDate,stops,journey:{mode,departTime:'08:00',returnTime:'16:00'}})).body.id;
    assert(id);
    const comparison=await c.post(`/api/trips/${id}/transport`,{legIndex:0,time:'08:00'});
    assert.equal(comparison.status,200,JSON.stringify(comparison.body));
    assert(comparison.body.options.some((o:any)=>o.mode==='train'&&o.groupPrice>0));
    const search=async(kind:string)=>{const r=await c.post(`/api/trips/${id}/searches`,{kind});assert.equal(r.status,200);await h.worker.drain();const done=(await c.get(`/api/searches/${r.body.searchId}`)).body;assert.equal(done.status,'complete',JSON.stringify(done));return done;};
    if(mode==='flight'){await search('flight');const offers=(await c.get(`/api/trips/${id}`)).body.offers;const f=offers.find((o:any)=>o.kind==='flight'&&o.role==='recommended');const selected=await c.post(`/api/offers/${f.id}/select`);assert.equal(selected.status,200);const checked=(await c.post(`/api/booking-sessions/${selected.body.id}/reprice`)).body;const handoff=await c.post(`/api/booking-sessions/${selected.body.id}/handoff`,{acceptedAmount:checked.repricedAmount,acceptedCurrency:'EUR',acceptConditions:true});assert.equal(handoff.status,200);assert.equal(handoff.body.state,'ready_for_handoff');assert.equal(handoff.body.handoff.type,'hosted_checkout');assert.equal((await c.post(`/api/booking-sessions/${selected.body.id}/handed-off`)).body.state,'handed_off');}
    const stays=await search('stay');assert.equal(stays.result.coverage.ok,true);assert.equal(stays.result.requiredNights,mode==='flight'?6:3);
    for(const st of stays.result.perStop){
      const offer=stays.offers.find((o:any)=>o.stopId===st.stopId&&o.role==='recommended');assert(offer);
      const selected=(await c.post(`/api/offers/${offer.id}/select`)).body;
      const repriced=(await c.post(`/api/booking-sessions/${selected.id}/reprice`)).body;
      const handoff=await c.post(`/api/booking-sessions/${selected.id}/handoff`,{acceptedAmount:repriced.repricedAmount,acceptedCurrency:'EUR',acceptConditions:true});
      assert.equal(handoff.status,200,JSON.stringify(handoff.body));assert.equal(handoff.body.state,'ready_for_handoff');assert.equal(handoff.body.handoff.type,'redirect');
      assert.equal((await c.post(`/api/booking-sessions/${selected.id}/handed-off`)).body.state,'handed_off');
    }
    assert.equal((await c.post(`/api/trips/${id}/plan`,{})).status,200);await h.worker.drain();
    const detail=(await c.get(`/api/trips/${id}`)).body;
    assert(['complete','incomplete'].includes(detail.trip.planStatus),detail.trip.planMessage);assert.equal(detail.days.length,mode==='flight'?7:4);
    assert.equal(detail.travelAdvice.mode,mode);
    const items=detail.days.flatMap((d:any)=>d.items);
    assert(items.some((i:any)=>i.venue?.mapsUrl&&i.sources.length));
    assert(items.some((i:any)=>['lunch','dinner'].includes(i.kind)&&i.venue));
    const checklist=(await c.get(`/api/trips/${id}/book`)).body;
    assert.equal(checklist.items.some((i:any)=>i.section==='flights'),mode==='flight');
    if(mode==='rental'){
      assert(checklist.items.some((i:any)=>i.title.includes('Rental collection near Brussels')));
      assert(!checklist.items.some((i:any)=>i.title==='Car rental in Paris'));
      assert(items.some((i:any)=>/Travel by rental car/.test(i.title)));
    }
    if(mode==='train')assert(!JSON.stringify(detail.days).includes('landed'));
    const pre=await buildPretripParams(h.ctx,me.id,id,false);
    assert.match(pre[11],/https:\/\/www.google.com\/maps\/dir/);
    if(mode==='rental'){assert.match(pre[6],/collection address\/time/);assert.match(pre[6],/deposit/);assert(!pre[6].includes('station/coach'));}
    if(mode==='train')assert.match(pre[6],/station\/coach/);
    if(mode==='flight'){assert.match(pre[2],/SN3711/);assert.match(pre[3],/NOT confirmed/);assert(items.some((i:any)=>i.kind==='travel'&&/flight SN3711/.test(i.title)));const arrival=detail.offers.find((o:any)=>o.kind==='flight'&&o.selected).data.offer.slices[0].segments.at(-1).arriveLocal.slice(11);assert(detail.days[0].items.every((i:any)=>i.startLocal.slice(11)>=arrival),JSON.stringify({arrival,items:detail.days[0].items.map((i:any)=>[i.startLocal,i.title])}));}
    await h.ctx.db.query("INSERT INTO notification_channels(user_id,kind,telegram_chat_id,verified_at,opted_in_at,daily_time,pretrip_time) VALUES($1,'telegram','synthetic-chat',now(),now(),'07:30','18:00')",[me.id]);
    assert.equal((await c.post(`/api/trips/${id}/finalize`)).status,200);await h.worker.drain();
    assert.equal(messages.length,1);assert.match(messages[0],/finalized/);assert.match(messages[0],/https:\/\/www.google.com\/maps\/dir/);
    await c.post(`/api/trips/${id}/finalize`);await h.worker.drain();assert.equal(messages.length,1,'no duplicate finalization');
    const scheduled=(await c.get(`/api/trips/${id}/notifications`)).body;
    const briefing=scheduled.find((n:any)=>n.kind==='pretrip_briefing');assert(briefing?.hasJob);
    h.clock.now=new Date(briefing.scheduledFor);await h.worker.drain();assert.equal(messages.length,2);assert.match(messages[1],/starts tomorrow/);assert.match(messages[1],/https:\/\/www.google.com\/maps\/dir/);
    const day=scheduled.find((n:any)=>n.kind==='daily_schedule');h.clock.now=new Date(day.scheduledFor);await h.worker.drain();assert.equal(messages.length,3);assert.match(messages[2],/Google Maps/);
    const cal=(await c.get(`/api/trips/${id}/calendar`)).body.content;assert.match(cal,/BEGIN:VALARM/);
    const outsider=await signUp(h,`other-${mode}@example.com`);assert.equal((await outsider.get(`/api/trips/${id}`)).status,404);
  } finally {setFetch((...args)=>fetch(...args));await h.close();}
});
