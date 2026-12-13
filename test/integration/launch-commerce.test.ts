import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { startHarness, signUp } from '../helpers/harness.ts';
import { PLACES } from '../helpers/mocks.ts';
import { setFetch } from '../../src/server/integrations/http.ts';

test('commercial launch gates, private quote persistence, verified review payments and refunds',async()=>{
 const h=await startHarness({COMMERCIAL_MODE:'true',COMMERCE_ENABLED:'false',OPEN_METEO_ALLOW_FREE_TIER:'true',CALLMEBOT_ENABLED:'true',SERPAPI_API_KEY:'SIM_KEY'});
 let stripeCalls=0,orderId='',refunded=false;
 try {
  const page=await fetch(h.base+'/privacy'),html=await page.text();
  assert.equal(page.headers.get('cache-control'),'no-cache');
  const js=/src="(\/app\.js\?v=([^"]+))"/.exec(html);assert(js,'unhashed frontend assets need a release version');
  assert(html.includes(`/styles.css?v=${js[2]}`));
  assert.equal((await fetch(h.base+js[1])).status,200,'versioned URL serves the bundle');
  assert.equal(h.ctx.cfg.openMeteo.allowFreeTier,false,'commercial mode cannot use non-commercial weather tier');assert.equal(h.ctx.cfg.callmebotEnabled,false);
  const c=await signUp(h,'launch-customer@example.com'),other=await signUp(h,'launch-other@example.com'),admin=await signUp(h,'admin@example.com');
  const id=(await c.post('/api/trips',{origin:PLACES.BRU,startDate:'2027-03-10',endDate:'2027-03-13',stops:[{place:PLACES.BCN,arriveDate:'2027-03-10',departDate:'2027-03-13'}]})).body.id;
  assert.equal((await c.post(`/api/trips/${id}/review-checkout`)).status,503);
  assert.equal((await c.get('/api/admin/launch')).status,404);
  assert.equal((await admin.get('/api/admin/launch')).body.ready,false);
  setFetch(async(input,init)=>{
    const u=new URL(String(input));
    if(u.hostname==='serpapi.com')return new Response(JSON.stringify(u.searchParams.get('engine')==='google_flights'?{best_flights:[]}:{directions:[{travel_mode:'Transit',duration:9000,trips:[{travel_mode:'Transit',title:'Train quote fixture',icon:'https://maps.gstatic.com/train.svg'}]}]}));
    assert.equal(u.hostname,'api.stripe.com');stripeCalls++;
    if(init?.method==='POST'){
      const p=init.body as URLSearchParams;orderId=p.get('client_reference_id')!;
      assert.equal(p.get('line_items[0][price_data][unit_amount]'),'1500');
      return new Response(JSON.stringify({id:'cs_test_fixture',url:'https://checkout.stripe.com/c/pay/cs_test_fixture',expires_at:Math.floor(h.clock.now.getTime()/1000)+3600,livemode:false}));
    }
    if(u.pathname.includes('payment_intents'))return new Response(JSON.stringify({id:'pi_fixture',status:'succeeded',amount_received:1500,currency:'eur',livemode:false,latest_charge:{amount_refunded:refunded?100:0}}));
    return new Response(JSON.stringify({id:'cs_test_fixture',mode:'payment',payment_status:'paid',livemode:false,client_reference_id:orderId,amount_total:1500,currency:'eur',payment_intent:'pi_fixture'}));
  });
  const comparison=(await c.post(`/api/trips/${id}/transport`,{legIndex:0,time:'09:00'})).body;
  const option=comparison.options.find((o:any)=>o.mode==='train');assert(option);
  const quote={legIndex:0,time:'09:00',optionId:option.id,amount:75,sourceUrl:'https://operator.example/public-fares'};
  assert.equal((await other.post(`/api/trips/${id}/transport/quotes`,quote)).status,404);
  assert.equal((await c.post(`/api/trips/${id}/transport/quotes`,{...quote,sourceUrl:'https://operator.example/?token=private'})).status,400);
  const saved=await c.post(`/api/trips/${id}/transport/quotes`,quote);assert.equal(saved.status,200,JSON.stringify(saved.body));assert.equal(saved.body[0].amount,75);assert.equal(saved.body[0].expired,false);
  assert.equal((await c.post(`/api/trips/${id}/transport`,{legIndex:0,time:'09:00'})).body.quotes.length,1);
  assert.equal((await c.get(`/api/trips/${id}/transport/quotes?legIndex=0&time=10:00`)).body.length,0);
  const trip=(await c.get(`/api/trips/${id}`)).body.trip;await c.patch(`/api/trips/${id}`,{version:trip.version,changes:{adults:2}});
  assert.equal((await c.get(`/api/trips/${id}/transport/quotes?legIndex=0&time=09:00`)).body.length,0,'party changes invalidate quoted context');
  h.clock.now=new Date(h.clock.now.getTime()+25*3600000);
  const trip2=(await c.get(`/api/trips/${id}`)).body.trip;await c.patch(`/api/trips/${id}`,{version:trip2.version,changes:{adults:1}});
  assert.equal((await c.get(`/api/trips/${id}/transport/quotes?legIndex=0&time=09:00`)).body[0].expired,true);
  assert((await c.get('/api/account/export')).body.transportQuotes.length);
  Object.assign(h.ctx.cfg.launch,{operatorName:'Test Operator',operatorAddress:'Test Address',supportEmail:'support@example.com',policiesApproved:true,independentWorker:true});
  Object.assign(h.ctx.cfg.email,{brevoApiKey:'test-only-mail',logOnly:false});
  h.ctx.cfg.openMeteo.apiKey='test-only-weather';
  Object.assign(h.ctx.cfg.commerce,{enabled:true,stripeKey:'sk_test_fixture',webhookSecret:'whsec_fixture',refundPolicy:'Test policy',bookingUrl:'https://www.booking.com/?aid=123'});
  assert.equal((await c.post(`/api/trips/${id}/review-checkout`)).status,503,'configuration does not substitute for worker evidence');
  await h.ctx.db.query("INSERT INTO kv_state(key,value) VALUES('worker:independent',$1)",[{at:h.clock.now.toISOString()}]);
  assert.equal((await admin.get('/api/admin/launch')).body.ready,true);
  assert.equal((await other.post(`/api/trips/${id}/review-checkout`)).status,404);
  const checkout=await c.post(`/api/trips/${id}/review-checkout`);assert.equal(checkout.status,200,JSON.stringify(checkout.body));assert.match(checkout.body.url,/checkout.stripe.com/);
  await c.post(`/api/trips/${id}/review-checkout`);assert.equal(stripeCalls,1,'repeated click reuses checkout');
  assert.equal((await c.get('/api/review-orders')).body[0].state,'pending','checkout creation is not payment');
  assert.equal((await other.get('/api/review-orders')).body.length,0);
  const event={id:'evt_fixture',type:'checkout.session.completed',livemode:false,data:{object:{id:'cs_test_fixture'}}};
  const send=async(e:any,valid=true)=>{
    const raw=JSON.stringify(e),time=Math.floor(h.clock.now.getTime()/1000),sig=crypto.createHmac('sha256','whsec_fixture').update(time+'.'+raw).digest('hex');
    return fetch(h.base+'/api/webhooks/stripe',{method:'POST',headers:{'Content-Type':'application/json','Stripe-Signature':`t=${time},v1=${valid?sig:'bad'}`},body:raw});
  };
  assert.equal((await send(event,false)).status,401);assert.equal((await c.get('/api/review-orders')).body[0].state,'pending');
  assert.equal((await send(event)).status,200);assert.equal((await c.get('/api/review-orders')).body[0].state,'paid');
  assert.equal((await c.post(`/api/trips/${id}/review-checkout`)).status,409);
  assert.equal((await other.get(`/api/admin/review-orders/${orderId}/plan`)).status,404);
  assert.equal((await admin.get(`/api/admin/review-orders/${orderId}/plan`)).status,200);
  assert.equal((await admin.post(`/api/admin/review-orders/${orderId}/deliver`,{note:'Reviewed route and vegetarian meals; confirm live provider availability.'})).status,200);
  await send(event);assert.equal((await c.get('/api/review-orders')).body[0].state,'delivered','duplicate payment cannot revert fulfillment');
  refunded=true;await send({id:'evt_refund',type:'charge.refunded',livemode:false,data:{object:{payment_intent:'pi_fixture',amount_refunded:100}}});
  await send(event);assert.equal((await c.get('/api/review-orders')).body[0].state,'refunded','late paid event cannot undo refund');
  assert.equal((await admin.post(`/api/admin/review-orders/${orderId}/deliver`,{note:'This must never be delivered after refund.'})).status,409);
  const partner=await fetch(h.base+'/api/partners/booking',{redirect:'manual'});assert.equal(partner.status,302);assert.equal(partner.headers.get('location'),'https://www.booking.com/?aid=123');
  const clicks=(await admin.get('/api/admin/review-orders')).body.partnerClicks;assert.equal(clicks[0].clicks,1);
  h.clock.now=new Date(h.clock.now.getTime()+6*60000);assert.equal((await admin.get('/api/admin/launch')).body.ready,false,'stale independent worker stops paid checkout');
 } finally {setFetch((...args)=>fetch(...args));await h.close();}
});
