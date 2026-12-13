// Public real-provider checks: no credentials, no bookings, no messages and no SerpApi searches.
import { OpenMeteo } from '../src/server/integrations/weather.ts';
import { OsmPlaces } from '../src/server/integrations/osm.ts';
process.env.LOG_SILENT='1';
const base=process.env.BETA_APP_URL??'https://travel-compass-3iji.onrender.com';
const results:{check:string;ok:boolean;detail:string}[]=[];
async function check(name:string,fn:()=>Promise<string>){if(process.argv.includes('--venues-only')&&name!=='Named venues near Strasbourg')return;try{results.push({check:name,ok:true,detail:await fn()});}catch(e){results.push({check:name,ok:false,detail:(e as Error).message});}}
async function json(path:string){const r=await fetch(base+path,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error(`HTTP ${r.status}`);return r.json();}
await check('Deployed readiness',async()=>{const r=await json('/api/ready');if(!r.ok)throw new Error('Database not ready');return 'HTTP 200; database ready';});
for(const city of ['Brussels','Paris','Prague'])await check(`City dropdown: ${city}`,async()=>{const rows=await json('/api/places?q='+encodeURIComponent(city));if(!Array.isArray(rows)||!rows.some(p=>Number.isFinite(p.lat)&&p.countryCode))throw new Error('No selectable geolocated city');return rows.slice(0,2).map(p=>p.name).join(' | ');});
await check('Non-commercial weather',async()=>{const weather=new OpenMeteo(undefined,true);const date=new Date(Date.now()+86400000).toISOString().slice(0,10);const r=await weather.forDates(48.58,7.75,[date],'Europe/Paris');if(!r[date])throw new Error('No weather returned');return `${date}: ${r[date].kind}`;});
await check('Named venues near Strasbourg',async()=>{const places=new OsmPlaces('https://overpass.private.coffee/api/interpreter','TravelCompass beta verification');const rows=await places.textSearch('top sights in Strasbourg',{near:{lat:48.58,lng:7.75,radiusM:8000},max:3});if(!rows.length)throw new Error('No named venues from map or sourced fallback');return rows.slice(0,3).map(p=>p.name).join(' | ');});
await check('Free beta mode',async()=>{const r=await json('/api/public/service');if(r.commercial||r.commerceEnabled||r.reviewsAvailable||r.partnerLinksAvailable)throw new Error('Commercial feature unexpectedly enabled');return 'Commercial mode, paid reviews and affiliate links disabled';});
console.log(JSON.stringify({checkedAt:new Date().toISOString(),results},null,2));
if(results.some(r=>!r.ok))process.exitCode=1;
