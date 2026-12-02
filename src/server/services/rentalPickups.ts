import type {AppContext} from '../context.ts';
import type {Place} from '../../shared/types.ts';
import {getOwnedTrip} from './trips.ts';
import {monthlyQuota} from '../http/guards.ts';
import {HttpError} from '../http/core.ts';
import {requestJson,NotConfiguredError,ProviderError} from '../integrations/http.ts';
import {haversineKm} from '../domain/time.ts';
export function rentalPickups(raw:any,origin:Place){
 return (raw.local_results??[]).flatMap((p:any)=>{
 const lat=p.gps_coordinates?.latitude,lng=p.gps_coordinates?.longitude;
 if(!p.title||!p.address||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||haversineKm(origin,{lat,lng})>35||!/car.?rental|car.?hire|location.*voiture/i.test([p.type,...(p.types??[]),...(p.type_ids??[])].join(' ')))return [];
 const safe=(s:any)=>typeof s==='string'&&s.startsWith('https://')&&!/[?&](api_key|key|token)=/i.test(s)?s:null;
 return [{name:String(p.title),address:String(p.address),distanceKm:Math.round(haversineKm(origin,{lat,lng})*10)/10,rating:typeof p.rating==='number'&&p.rating>=0&&p.rating<=5?p.rating:null,website:safe(p.website),mapsUrl:`https://www.google.com/maps/search/?${new URLSearchParams({api:'1',query:`${lat},${lng}`,...(p.place_id?{query_place_id:p.place_id}:{})})}`,hours:p.operating_hours&&typeof p.operating_hours==='object'?Object.entries(p.operating_hours).map(([k,v])=>`${k}: ${v}`).join(' · '):'Opening hours unavailable'}];
 }).sort((a:any,b:any)=>a.distanceKm-b.distanceKm).slice(0,6);
}
export async function searchRentalPickups(ctx:AppContext,userId:string,tripId:string){
 const trip=await getOwnedTrip(ctx,userId,tripId);if(!trip.origin)throw new HttpError(400,'invalid_input','Add an origin city first.');
 const key=`rentals:${tripId}:${trip.version}`;const hit=(await ctx.db.query<{value:any}>('SELECT value FROM provider_cache WHERE key=$1 AND expires_at>$2',[key,ctx.now()])).rows[0];if(hit)return {...hit.value,cached:true};
 if(!ctx.cfg.serpapi.apiKey)throw new NotConfiguredError('serpapi',['SERPAPI_API_KEY']);await monthlyQuota(ctx.db,ctx.cfg)('serpapi');
 const p=trip.origin;const qs=new URLSearchParams({engine:'google_maps',type:'search',q:`car rental in ${p.cityName??p.name}`,ll:`@${p.lat},${p.lng},12z`,hl:'en',api_key:ctx.cfg.serpapi.apiKey});
 const raw=await requestJson<any>(`https://serpapi.com/search.json?${qs}`,{provider:'serpapi',operation:'rental_pickups',timeoutMs:15000,retries:0,userId});if(raw.error)throw new ProviderError('serpapi','Rental pickup search unavailable',200,false);
 const result={locations:rentalPickups(raw,p),retrievedAt:ctx.now().toISOString(),note:'Pickup locations sorted by distance from your origin. Ratings are map ratings, not rental prices. Confirm availability, dated pickup/return hours, cross-border permission, deposit and final group cost on the provider website.'};
 await ctx.db.query('INSERT INTO provider_cache(key,value,expires_at) VALUES($1,$2,$3) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,expires_at=EXCLUDED.expires_at',[key,result,new Date(ctx.now().getTime()+30*60000)]);return result;
}
