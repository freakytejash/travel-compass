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
  if(cached.rows.length) return {...cached.rows[0].value,cached:true};
  if(inFlight.has(key)) return inFlight.get(key)!;
  const run=(async()=>{
    const quota=monthlyQuota(ctx.db,ctx.cfg);
    const result=await new SerpTransport(ctx.cfg.serpapi.apiKey,()=>quota('serpapi')).search(request,userId);
    // Do not turn temporary outages into a cached empty search.
    if(result.checks.some(c=>c.status==='found')) await ctx.db.query('INSERT INTO provider_cache(key,value,expires_at) VALUES($1,$2,$3) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,expires_at=EXCLUDED.expires_at',[key,result,new Date(ctx.now().getTime()+30*60000)]);
    return {...result,cached:false};
  })();inFlight.set(key,run);try{return await run;}finally{inFlight.delete(key);}
}
