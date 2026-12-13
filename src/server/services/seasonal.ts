import { refreshedPrague } from './pragueRefresh.ts';
import { pragueMarketContext } from './pragueGuide.ts';
import {requestJson} from '../integrations/http.ts';
import {sanitiseExternalText} from '../domain/planQuality.ts';
import type {Place} from '../../shared/types.ts';
export interface SeasonalContext {theme:string;verified:boolean;provenance?:'curated'|'runtime'|'unconfirmed';expiresAt?:string|null;researchUrl?:string;notes:string[];sourceUrl:string|null;retrievedAt:string;marketStart?:string;marketEnd?:string;cathedralMarket?:boolean;pragueMarkets?:NonNullable<ReturnType<typeof pragueMarketContext>>['events'];}
export function seasonalTheme(date:string,latitude=50){const original=Number(date.slice(5,7));if(Math.abs(latitude)<23.5)return 'Local festivals, holidays and seasonal events';if(latitude<0&&(original===11||original===12))return 'Christmas and summer events';const m=latitude<0?(original+5)%12+1:original;return m===11||m===12?'Christmas markets and winter events':m>=3&&m<=5?'Spring gardens, blossom and local festivals':m>=6&&m<=8?'Summer events, daylight and heat-aware activities':m>=9&&m<=10?'Autumn festivals and harvest events':'Winter activities, daylight and weather alternatives';}
export function parseStrasbourgSeason(text:string,year:number):{marketStart:string;marketEnd:string}|null{
 const clean=sanitiseExternalText(text,30000);
 const m=/du\s+(?:\w+\s+)?(\d{1,2})\s+novembre\s+au\s+(?:\w+\s+)?(\d{1,2})\s+d[ée]cembre\s+(\d{4})/i.exec(clean);
 if(!m||Number(m[3])!==year||Number(m[1])>30||Number(m[2])!==24||!/24 d[ée]cembre.{0,50}11h30.{0,20}18h00/i.test(clean)||!/aucun chalet n.est ouvert le 25 d[ée]cembre/i.test(clean))return null;
 return {marketStart:`${year}-11-${m[1].padStart(2,'0')}`,marketEnd:`${year}-12-24`};
}
const cache=new Map<number,{at:number;data:Promise<SeasonalContext>}>();
export async function seasonalContext(place:Place,start:string,end:string,now=new Date()):Promise<SeasonalContext>{
 const theme=seasonalTheme(start,place.lat),base={theme,researchUrl:`https://www.google.com/search?${new URLSearchParams({q:`${place.cityName??place.name} ${start} ${end} ${theme} official dates opening hours`})}`,verified:false,notes:[`Research ${theme.toLowerCase()} for your exact dates. Event dates, holiday hours and availability need current official confirmation.`],sourceUrl:null,retrievedAt:new Date().toISOString()};
 const official=refreshedPrague(place,start,end,now);
 if(official)return {...base,theme:'Prague Christmas markets',verified:true,provenance:'runtime',sourceUrl:official.sourceUrl,retrievedAt:official.retrievedAt,pragueMarkets:official.events,notes:['Official structured event dates retrieved. Check same-day notices and holiday hours.']};
 const prague = pragueMarketContext(place, start, end, now);
 if (prague) return { ...base, theme: 'Prague Christmas markets', verified: false, provenance: 'curated', expiresAt: prague.expiresAt, sourceUrl: prague.sourceUrl, retrievedAt: prague.retrievedAt, pragueMarkets: prague.events, notes: [
   `Curated guide last checked ${prague.retrievedAt.slice(0,10)}; not refreshed live. ${prague.expired ? 'Research has expired: market visits are not automatically scheduled. Recheck official dates.' : 'Recheck the official programme before booking; dates and hours may change.'}`,
   ...prague.events.map(event => `${event.name}: ${event.first} to ${event.last}.`),
   'Check holiday venue hours. Zličín P+R and Metro B are an option for a daytime visit if you are driving.',
 ] };
 if(place.countryCode!=='FR'||!/(strasbourg)/i.test(place.cityName??place.name)||!['11','12'].includes(start.slice(5,7)))return base;
 const year=Number(start.slice(0,4));let hit=cache.get(year);
 if(!hit||Date.now()-hit.at>24*3600000){const data=(async()=>{const url='https://noel.strasbourg.eu/foire-aux-questions/';try{const html=await requestJson<string>(url,{provider:'seasonal_official',operation:'strasbourg_christmas',text:true,timeoutMs:8000,retries:0});const dates=parseStrasbourgSeason(html,year);if(!dates)return {...base,sourceUrl:url,notes:['Strasbourg is a Christmas-market destination, but this edition’s exact dates could not be verified. Check the official programme before planning a market visit.']};const markets=await requestJson<string>('https://www.strasbourg.eu/en/web/noel/markets',{provider:'seasonal_official',operation:'strasbourg_market_locations',text:true,timeoutMs:8000,retries:0}).catch(()=> ''); const cathedralMarket=markets.includes(String(year))&&/Around the Cathedral/i.test(markets); return {...base,...dates,cathedralMarket,verified:true,provenance:'runtime' as const,sourceUrl:url,notes:[`Official ${year} edition: markets run ${dates.marketStart} to ${dates.marketEnd}. Christmas Eve closes at 18:00; no market stalls on 25 December or afterwards.`,`Keep the car outside the historic market centre; use park-and-ride plus tram or walk. Confirm parking, rental branch hours and restaurant holiday opening before booking.`]};}catch{return {...base,sourceUrl:url,notes:['Official Christmas-market research is temporarily unavailable. Do not assume the market is open on Christmas Day.']};}})();hit={at:Date.now(),data};cache.set(year,hit);if(cache.size>5)cache.delete(cache.keys().next().value!);}
 const result=await hit.data;
 if(!result.verified && Date.now()-hit.at>5*60000)cache.delete(year);
 return {...result,notes:[...result.notes,...(result.verified&&end>result.marketEnd!?['Your trip includes days after the markets close. Prioritise markets before closure; plan walks and individually confirmed attractions afterwards.']:[])]};
}
export function seasonalDayNote(c:SeasonalContext,date:string){
 if (c.pragueMarkets) {
   const open = c.pragueMarkets.filter(event => event.first <= date && date <= event.last);
   return open.length ? `${c.provenance==='runtime'?'Official structured event dates':'Curated market dates'} overlap this day (confirm opening): ${open.map(event => event.name).join(', ')}. Check the official programme for holiday hours.` : 'No current curated market dates available for this day; check the official programme.';
 }
 if (c.verified && c.marketStart && date < c.marketStart) return 'This date is before the Christmas markets open.';
 return c.verified&&c.marketEnd&&date>c.marketEnd?'Christmas-market stalls are closed today. Plan a city walk; confirm every restaurant and indoor venue directly.':c.verified&&date===c.marketEnd?'Christmas markets close at 18:00 today. Visit before closing and reserve an independently confirmed Christmas Eve dinner.':c.verified?'Prioritise the Christmas markets while they are open; verify same-day official notices.':c.notes[0];}
