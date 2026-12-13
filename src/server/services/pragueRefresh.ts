import { requestJson } from '../integrations/http.ts';
import type { Place } from '../../shared/types.ts';
import { isPrague } from '../../shared/prague.ts';
import { PRAGUE_MARKETS } from './pragueGuide.ts';

// Only structured Event data from the official page is accepted. Text mentioning a year is not proof.
export function parseOfficialPragueEvents(html:string,start:string,end:string,now:Date) {
  const known=PRAGUE_MARKETS;
  const events:any[]=[];
  const visit=(v:any):void=>{
    if(Array.isArray(v)){v.forEach(visit);return;}
    if(!v||typeof v!=='object')return;
    const types=Array.isArray(v['@type'])?v['@type']:[v['@type']];
    if(types.some((t:any)=>typeof t==='string'&&/(^|\/)Event$/.test(t))){
      const name=String(v.name??'').toLowerCase();
      const match=known.find(k=>name.includes(k.id==='old-town'?'old town square':k.id==='wenceslas'?'wenceslas':'náměstí míru'));
      const first=String(v.startDate??'').slice(0,10),last=String(v.endDate??'').slice(0,10);
      if(match&&/^\d{4}-\d{2}-\d{2}$/.test(first)&&/^\d{4}-\d{2}-\d{2}$/.test(last)&&!Number.isNaN(Date.parse(first))&&!Number.isNaN(Date.parse(last))&&new Date(first).toISOString().slice(0,10)===first&&new Date(last).toISOString().slice(0,10)===last&&first<=last&&last>=start&&first<=end&&Date.parse(last)-Date.parse(first)<100*86400000){
        events.push({...match,first,last,hours:null});
      }
    }
    for(const child of Object.values(v))if(child&&typeof child==='object')visit(child);
  };
  for(const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    try{visit(JSON.parse(m[1]));}catch{/* Unusable structured data must not become verified. */}
  }
  return events.length?{events:[...new Map(events.map(e=>[e.id,e])).values()],sourceUrl:'https://prague.eu/en/christmas-markets/',retrievedAt:now.toISOString()}:null;
}
const cache=new Map<string,{at:number;data:ReturnType<typeof parseOfficialPragueEvents>}>();
const inFlight=new Map<string,Promise<ReturnType<typeof parseOfficialPragueEvents>>>();
export function refreshedPrague(place:Place,start:string,end:string,now:Date) {
  if(!isPrague(place))return null;
  const entry=cache.get(start+'|'+end);
  return entry&&now.getTime()-entry.at<24*3600000?entry.data:null;
}
export async function refreshPrague(place:Place,start:string,end:string,now:Date) {
  if(!isPrague(place))return null;
  const key=start+'|'+end,hit=cache.get(key);
  if(hit&&now.getTime()-hit.at<15*60000)return hit.data;
  if(inFlight.has(key))return inFlight.get(key)!;
  const run=(async()=>{
    let data:ReturnType<typeof parseOfficialPragueEvents>=null;
    try{const html=await requestJson<string>('https://prague.eu/en/christmas-markets/',{provider:'seasonal_official',operation:'prague_christmas',text:true,timeoutMs:8000,retries:0});data=parseOfficialPragueEvents(html,start,end,now);}catch{/* Keep curated provenance on failure. */}
    cache.set(key,{at:now.getTime(),data});if(cache.size>50)cache.delete(cache.keys().next().value!);
    return data;
  })();inFlight.set(key,run);try{return await run;}finally{inFlight.delete(key);}
}
