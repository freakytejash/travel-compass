// Dated mode searches with the existing SerpApi allowance; no paid integration is enabled.
import crypto from 'node:crypto';
import type { Place } from '../../shared/types.ts';
import { drivingCost, type CarCosts, type TransportOption } from '../../shared/transport.ts';
import { fromLocal } from '../domain/time.ts';
import { NotConfiguredError, ProviderError, requestJson, explainFailure } from './http.ts';
export interface TransportRequest { from: Place; to: Place; date: string; time: string; adults: number; currency: string; carCosts?: CarCosts; }
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const money = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const https = (v: unknown, fallback: string) => typeof v === 'string' && v.startsWith('https://') && !/[?&](api_key|key|token)=/i.test(v) ? v : fallback;
const id = (v: unknown) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,16);
export function routeLink(i: TransportRequest, mode: string) {
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api:'1', origin:`${i.from.lat},${i.from.lng}`, destination:`${i.to.lat},${i.to.lng}`, travelmode: mode === 'car' ? 'driving' : 'transit' })}`;
}
export function normaliseDirections(raw: any, i: TransportRequest, requested: 'car'|'train'|'bus', at: string): TransportOption[] {
  return (Array.isArray(raw?.directions) ? raw.directions : []).flatMap((r: any) => {
    if (!positive(r.duration)) return [];
    if (requested === 'car' && r.travel_mode !== 'Driving') return [];
    if (requested !== 'car' && r.travel_mode !== 'Transit') return [];
    const trips = Array.isArray(r.trips) ? r.trips : [];
    const transit = trips.filter((t: any) => !/^walk(?:ing)?$/i.test(t.travel_mode??'') && !/^walk(?:ing)?\b/i.test(t.title??''));
    const hasBus = transit.some((t: any) => /bus|coach/i.test(`${t.icon ?? ''} ${t.travel_mode}`));
    const hasRail = transit.some((t: any) => /train|rail|tram|subway|metro/i.test(`${t.icon ?? ''} ${t.travel_mode}`));
    const mode = requested === 'car' ? 'car' : hasBus && !hasRail ? 'bus' : hasRail && !hasBus ? 'train' : 'mixed';
    const distanceKm = positive(r.distance) ? r.distance / 1000 : null;
    const groupPrice = requested === 'car' ? distanceKm !== null && i.carCosts ? drivingCost(distanceKm, i.carCosts) : null : money(r.cost) && /^[A-Z]{3}$/.test(r.currency ?? '') ? Math.round(r.cost * i.adults * 100)/100 : null;
    const details = trips.slice(0,10).map((t:any) => [t.title, t.start_stop?.name, t.end_stop?.name, t.formatted_duration].filter(Boolean).join(' · '));
    const option: TransportOption = { id:id([mode,r.duration,r.cost,details]), mode, title: requested === 'car' ? `Drive${r.via ? ` via ${r.via}` : ''}` : `${mode==='train'?'Train':mode==='bus'?'Bus / coach':'Public transport'} journey${transit.find((t:any)=>t.title)?.title ? ` · ${transit.find((t:any)=>t.title).title}` : ''}`, minutes:Math.ceil(r.duration/60), distanceKm, groupPrice,
      currency:requested === 'car' ? i.currency : r.currency ?? i.currency, estimated:true,
      priceBasis: requested === 'car' ? i.carCosts ? 'Group driving estimate: fuel + entered tolls, parking and rental total. Excludes insurance, deposits and vehicle wear.' : 'Enter fuel, tolls, parking and rental costs to estimate the group total.' : 'Indicative standard adult fare × travellers; confirm passenger rules, availability and final ticket price.',
      details:[...details, ...(Array.isArray(r.extensions) ? r.extensions.filter((x:unknown)=>typeof x==='string').slice(0,4):[])], link:routeLink(i,requested), retrievedAt:at };
    return [option];
  });
}
export function normaliseTransportFlights(raw:any, i:TransportRequest, at:string): TransportOption[] {
  const fallback=`https://www.google.com/travel/flights?${new URLSearchParams({q:`One-way flights ${i.from.name} to ${i.to.name} ${i.date} ${i.adults} adults`})}`;
  return [...(raw.best_flights??[]),...(raw.other_flights??[])].filter((f:any)=>money(f.price)&&positive(f.total_duration)).slice(0,8).map((f:any)=>({
    id:id(['flight',f]),mode:'flight',title:(f.flights??[]).map((s:any)=>`${s.airline} ${s.flight_number}`).join(' → ')||'Flight', minutes:f.total_duration+180, distanceKm:null,groupPrice:f.price,currency:i.currency,estimated:false,
    priceBasis:'Provider one-way fare for the requested adults. Airport transfers, baggage and optional extras may cost more; duration adds 3 hours for airports/transfers.',
    details:(f.flights??[]).map((s:any)=>`${s.departure_airport?.id} ${s.departure_airport?.time} → ${s.arrival_airport?.id} ${s.arrival_airport?.time}`),link:https(raw.search_metadata?.google_flights_url,fallback),retrievedAt:at,
  }));
}
export class SerpTransport {
  key: string | undefined; quota: () => Promise<void>;
  constructor(key: string | undefined, quota: () => Promise<void>) { this.key=key;this.quota=quota; }
  async search(i:TransportRequest,userId:string) {
    if(!this.key) throw new NotConfiguredError('Transport comparison',['SERPAPI_API_KEY']);
    const timeZone=i.from.timeZone;
    if(!timeZone) throw new ProviderError('transport','Origin time zone is missing. Choose a city or airport again.',null,false);
    const at=new Date().toISOString(); const options:TransportOption[]=[]; const checks:{mode:string;status:string;note:string}[]=[];
    // Sequential reservations keep quota checks current; bounded requests fit an HTTP request window.
    for(const mode of ['train','bus','car','flight'] as const) {
      const airport=(p:Place)=>p.kind==='airport'?p.iata:p.airports?.[0]?.iata??p.iata;
      if(mode==='flight' && (!airport(i.from)||!airport(i.to)||airport(i.from)===airport(i.to))) {checks.push({mode,status:'unavailable',note:'Choose distinct airports for a flight comparison.'});continue;}
      try {
        await this.quota();
        const params:Record<string,string>=mode==='flight'?{engine:'google_flights',type:'2',departure_id:airport(i.from)!,arrival_id:airport(i.to)!,outbound_date:i.date,adults:String(i.adults),currency:i.currency}:{engine:'google_maps_directions',start_coords:`${i.from.lat},${i.from.lng}`,end_coords:`${i.to.lat},${i.to.lng}`,travel_mode:mode==='car'?'0':'3',...(mode==='car'?{}:{prefer:mode}),time:`depart_at:${Math.floor(fromLocal(`${i.date}T${i.time}`,timeZone).getTime()/1000)}`,distance_unit:'0'};
        const r=await requestJson<any>(`https://serpapi.com/search.json?${new URLSearchParams({...params,hl:'en',api_key:this.key})}`,{provider:'serpapi',operation:`transport.${mode}`,userId,retries:0,timeoutMs:10000});
        if(r.error && !/empty results|hasn't returned any results|no routes|no results/i.test(r.error)) throw new ProviderError('serpapi',String(r.error).slice(0,140),200,false);
        const found=mode==='flight'?normaliseTransportFlights(r,i,at):normaliseDirections(r,i,mode,at);
        options.push(...found); checks.push({mode,status:found.length?'found':'unavailable',note:found.length?`${found.length} routes; transit preferences are not a guarantee of the returned vehicle type.`:'No route returned for the requested date/time; this does not prove no service exists.'});
      } catch(e) { checks.push({mode,status:'failed',note:explainFailure(e)}); }
    }
    return {options:[...new Map(options.map(o=>[o.id,o])).values()],checks,retrievedAt:at};
  }
}
