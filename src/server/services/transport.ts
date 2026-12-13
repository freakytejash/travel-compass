import crypto from 'node:crypto';
import type { AppContext } from '../context.ts';
import { getOwnedTrip, getStops } from './trips.ts';
import { HttpError } from '../http/core.ts';
import { monthlyQuota } from '../http/guards.ts';
import { SerpTransport } from '../integrations/transport.ts';
const inFlight = new Map<string,Promise<any>>();
export async function transportLegs(ctx:AppContext,userId:string,tripId:string) {
  const trip=await getOwnedTrip(ctx,userId,tripId);const stops=await getStops(ctx.db,tripId);
  const legs=[];
  if(trip.origin && stops[0] && trip.startDate) legs.push({from:trip.origin,to:stops[0].place,date:trip.startDate,label:'Outbound'});
  for(let n=0;n<stops.length-1;n++) legs.push({from:stops[n].place,to:stops[n+1].place,date:stops[n].departDate,label:'Between destinations'});
  if(trip.origin && stops.length && trip.endDate) legs.push({from:stops.at(-1)!.place,to:trip.origin,date:trip.endDate,label:'Return'});
  return {trip,legs,note:'Each leg compares one-way journeys for the same party. Search up to 4 provider requests per leg, cached for 30 minutes. Transit fares are indicative; vehicle preferences can return mixed routes. Flights use the first associated airport. Check the Flights tab for wider nearby-airport comparisons.'};
}
export async function compareTransport(ctx:AppContext,userId:string,tripId:string,legIndex:number,time:string) {
  const {trip,legs}=await transportLegs(ctx,userId,tripId);const leg=legs[legIndex];
  if(leg && leg.date < ctx.now().toISOString().slice(0,10)) throw new HttpError(400,'invalid_input','Live transport comparisons require today or a future travel date.');
  if(!leg) throw new HttpError(400,'invalid_input','Choose a valid journey leg.');
  const request={...leg,time,adults:trip.adults,currency:trip.currency};
  const key='transport:'+crypto.createHash('sha256').update(JSON.stringify({userId,tripId,schema:2,version:trip.version,request})).digest('hex');
  const cached=await ctx.db.query<{value:any}>('SELECT value FROM provider_cache WHERE key=$1 AND expires_at > $2',[key,ctx.now()]);
  if(cached.rows.length) return withQuotes(ctx,userId,tripId,legIndex,time,{...cached.rows[0].value,cached:true});
  if(inFlight.has(key)) return withQuotes(ctx,userId,tripId,legIndex,time,await inFlight.get(key)!);
  const run=(async()=>{
    const quota=monthlyQuota(ctx.db,ctx.cfg);
    const result=await new SerpTransport(ctx.cfg.serpapi.apiKey,()=>quota('serpapi')).search(request,userId);
    // Do not turn temporary outages into a cached empty search.
    if(result.checks.some(c=>c.status==='found')) await ctx.db.query('INSERT INTO provider_cache(key,value,expires_at) VALUES($1,$2,$3) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,expires_at=EXCLUDED.expires_at',[key,result,new Date(ctx.now().getTime()+30*60000)]);
    return {...result,cached:false};
  })();inFlight.set(key,run);try{return await withQuotes(ctx,userId,tripId,legIndex,time,await run);}finally{inFlight.delete(key);}
}

// Quote identity includes all journey details and the actual route, never just a transient result id.
function quoteContext(leg: any, adults: number, currency: string, time: string) {
  return crypto.createHash('sha256').update(JSON.stringify({ leg, adults, currency, time })).digest('hex');
}
function optionKey(option: any) {
  return crypto.createHash('sha256').update(JSON.stringify([option.mode, option.title, option.link, option.minutes])).digest('hex');
}
export async function savedTransportQuotes(ctx: AppContext, userId: string, tripId: string, legIndex: number, time: string) {
  const { trip, legs } = await transportLegs(ctx, userId, tripId);
  if (!legs[legIndex]) throw new HttpError(400, 'invalid_input', 'Choose a valid journey leg.');
  const context = quoteContext(legs[legIndex], trip.adults, trip.currency, time);
  const rows = await ctx.db.query<any>('SELECT id, option_key, amount, currency, source_url, checked_at, expires_at FROM transport_quotes WHERE trip_id=$1 AND context_key=$2 AND user_id=$3', [tripId, context, userId]);
  return rows.rows.map(q => ({ id: q.id, optionKey: q.option_key, amount: Number(q.amount), currency: q.currency, sourceUrl: q.source_url, checkedAt: q.checked_at, expiresAt: q.expires_at, expired: new Date(q.expires_at) <= ctx.now() }));
}
export async function saveTransportQuote(ctx: AppContext, userId: string, tripId: string, input: { legIndex: number; time: string; optionId: string; amount: number; sourceUrl: string }) {
  const { trip, legs } = await transportLegs(ctx, userId, tripId);
  const leg = legs[input.legIndex];
  if (!leg) throw new HttpError(400, 'invalid_input', 'Choose a valid journey leg.');
  let url: URL;
  try { url = new URL(input.sourceUrl); } catch { throw new HttpError(400, 'invalid_input', 'Enter the public operator quote page URL.'); }
  if (url.protocol !== 'https:' || url.username || url.password || /token|secret|password|api.?key|session/i.test(url.search)) throw new HttpError(400, 'invalid_input', 'Use a public HTTPS operator URL without private tokens.');
  const key='transport:'+crypto.createHash('sha256').update(JSON.stringify({userId,tripId,schema:2,version:trip.version,request:{...leg,time:input.time,adults:trip.adults,currency:trip.currency}})).digest('hex');
  const cached = await ctx.db.query<{value:any}>('SELECT value FROM provider_cache WHERE key=$1 AND expires_at > $2', [key, ctx.now()]);
  const option = cached.rows[0]?.value.options.find((o:any) => o.id === input.optionId && !['car','rental'].includes(o.mode));
  if (!option) throw new HttpError(409, 'quote_context_expired', 'Run the comparison again before saving this quote.');
  await ctx.db.query(`INSERT INTO transport_quotes(user_id,trip_id,context_key,option_key,amount,currency,source_url,checked_at,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT(trip_id,context_key,option_key) DO UPDATE SET amount=EXCLUDED.amount,source_url=EXCLUDED.source_url,checked_at=EXCLUDED.checked_at,expires_at=EXCLUDED.expires_at`,
    [userId,tripId,quoteContext(leg,trip.adults,trip.currency,input.time),optionKey(option),input.amount,trip.currency,url.href,ctx.now(),new Date(ctx.now().getTime()+24*3600000)]);
  return savedTransportQuotes(ctx,userId,tripId,input.legIndex,input.time);
}
export async function removeTransportQuote(ctx:AppContext,userId:string,tripId:string,id:string) {
  await getOwnedTrip(ctx,userId,tripId);
  await ctx.db.query('DELETE FROM transport_quotes WHERE id=$1 AND trip_id=$2 AND user_id=$3',[id,tripId,userId]);
  return {ok:true};
}
async function withQuotes(ctx:AppContext,userId:string,tripId:string,legIndex:number,time:string,result:any) {
  const quotes=await savedTransportQuotes(ctx,userId,tripId,legIndex,time);
  return {...result,options:result.options.map((o:any)=>({...o,quoteKey:optionKey(o)})),quotes};
}
