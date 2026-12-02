// Named listings with source coordinates from Wikivoyage, CC BY-SA. No AI-generated venues.
import type { PlaceResult, PlacesProvider } from './types.ts';
import { haversineKm } from '../domain/time.ts';
import { requestJson } from './http.ts';

const clean = (s: string) => s.replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, '$1').replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1').replace(/<[^>]*>/g, '').replace(/'{2,}/g, '').replace(/\{\{[^{}]*\}\}/g, '').replace(/\s+/g, ' ').trim();
function parts(text: string): string[] {
  const out: string[] = []; let start = 0, braces = 0, links = 0;
  for (let i=0;i<text.length;i++) {
    const pair=text.slice(i,i+2);
    if(pair==='{{'){braces++;i++;} else if(pair==='}}'){braces--;i++;} else if(pair==='[['){links++;i++;} else if(pair===']]'){links--;i++;}
    else if(text[i]==='|' && !braces && !links){out.push(text.slice(start,i));start=i+1;}
  } out.push(text.slice(start));return out;
}
export function wikivoyageListings(text:string, sourceUrl:string): PlaceResult[] {
  const out: PlaceResult[]=[];
  for(let i=0;i<text.length-1;i++) {
    if(text.slice(i,i+2)!=='{{' || !/^\{\{\s*(see|do|eat|drink|listing)\s*\|/i.test(text.slice(i)))continue;
    let depth=1,end=i+2;
    while(end<text.length-1 && depth){const p=text.slice(end,end+2);if(p==='{{'){depth++;end+=2;}else if(p==='}}'){depth--;end+=2;}else end++;}
    if(depth)continue;
    const fields=parts(text.slice(i+2,end-2));const kind=fields.shift()!.trim().toLowerCase();const data:Record<string,string>={};
    for(const f of fields){const eq=f.indexOf('=');if(eq>0)data[f.slice(0,eq).trim().toLowerCase()]=f.slice(eq+1).trim();}
    if(kind === 'listing') continue; // Generic listings include offices and services, not necessarily activities.
    const lat=Number(data.lat),lng=Number(data.long);const name=clean(data.name??'');
    if(!name || !data.lat || !data.long || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180)continue;
    const description=clean(data.content??'');
    const veg=/\b(vegetarian|vegan) (restaurant|cafe|café|options|dishes|food)\b/i.test(description+' '+name) && !/\b(no|not) (vegetarian|vegan)\b/i.test(description);
    const website=/^https:\/\//.test(data.url??'')?data.url:null;
    out.push({placeId:`wikivoyage:${sourceUrl.split('/').pop()}:${lat},${lng}:${name}`,name,address:clean(data.address??'')||`${lat}, ${lng} (street address not listed)`,lat,lng,
      mapsUrl:`https://www.google.com/maps/search/?${new URLSearchParams({api:'1',query:`${lat},${lng}`})}`,website,weekdayDescriptions:null,priceLevel:null,priceRange:null,rating:null,
      servesVegetarianFood:veg?true:null,servesBreakfast:null,servesLunch:null,servesDinner:null,reservable:null,
      summary:[description,'Community travel-guide listing; verify opening hours, holiday closures, availability and menus before visiting.',data.lastedit?`Listing last edited ${clean(data.lastedit)}.`:''].filter(Boolean).join(' '),
      types:[kind==='eat'?'restaurant':kind==='drink'?'cafe':kind==='see'?'attraction':'tourist_attraction'],businessStatus:null,attributions:['Wikivoyage contributors (CC BY-SA)',sourceUrl],facts:`Wikivoyage listing: ${description}`});
    i=end-1;
  }return out;
}
export class WikivoyagePlaces implements PlacesProvider {
  name='wikivoyage';private cache=new Map<string,{at:number;data:Promise<PlaceResult[]>}>();private ua:string;
  constructor(userAgent:string){this.ua=userAgent;} configured(){return true;}
  async textSearch(query:string, opts:{near?:{lat:number;lng:number;radiusM:number};max?:number;userId?:string|null}):Promise<PlaceResult[]> {
    const city=/\b(?:in|near) (.+)$/i.exec(query)?.[1]?.trim();if(!city || !opts.near)return [];
    const key=city.toLowerCase();let hit=this.cache.get(key);
    if(!hit || Date.now()-hit.at>6*3600_000){
      const params=new URLSearchParams({action:'query',prop:'revisions',rvprop:'content',rvslots:'main',titles:city,redirects:'1',format:'json',formatversion:'2'});
      const data=requestJson<any>(`https://en.wikivoyage.org/w/api.php?${params}`,{provider:'wikimedia',operation:'venue_listings',headers:{'User-Agent':this.ua},timeoutMs:10000,retries:0,userId:opts.userId}).then(r=>{const page=r.query?.pages?.[0];return wikivoyageListings(page?.revisions?.[0]?.slots?.main?.content??'',`https://en.wikivoyage.org/wiki/${encodeURIComponent((page?.title??city).replaceAll(' ','_'))}`);});
      hit={at:Date.now(),data};this.cache.set(key,hit);if(this.cache.size>100)this.cache.delete(this.cache.keys().next().value!);data.catch(()=>this.cache.delete(key));
    }
    const food=/breakfast|cafe|café|restaurant|lunch|dinner|food in/i.test(query);const hike=/hik|trail/i.test(query);const indoor=/museum|gallery|indoor/i.test(query);
    return (await hit.data).filter(p=>haversineKm(opts.near!,p)<=opts.near!.radiusM/1000).filter(p=>hike?false:food?['restaurant','cafe'].some(t=>p.types.includes(t)):!p.types.includes('restaurant')&&!p.types.includes('cafe')).filter(p=>!indoor||/museum|gallery/i.test(p.name+' '+p.summary)).sort((a,b)=>/vegetarian|vegan/i.test(query)?Number(!!b.servesVegetarianFood)-Number(!!a.servesVegetarianFood):0).slice(0,opts.max??12);
  }
}
