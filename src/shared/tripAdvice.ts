import type {Place} from './types.ts';
export type JourneyMode='auto'|'car'|'train'|'bus'|'flight';
export interface JourneyPreferences {mode:JourneyMode;departTime:string;returnTime:string;}
export const DEFAULT_JOURNEY:JourneyPreferences={mode:'auto',departTime:'08:00',returnTime:'16:00'};
export function tripAdvice(trip:{origin:Place|null;adults:number},stops:{place:Place}[], preference:JourneyPreferences=DEFAULT_JOURNEY, selectedFlight=false){
 const dest=stops[0]?.place,origin=trip.origin;
 let km:number|null=null;if(dest&&origin){const r=Math.PI/180;const a=Math.sin((dest.lat-origin.lat)*r/2)**2+Math.cos(origin.lat*r)*Math.cos(dest.lat*r)*Math.sin((dest.lng-origin.lng)*r/2)**2;km=6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));}
 const central=(p:Place)=>['BE','NL','LU','FR','DE','CH','AT','CZ','PL','SK'].includes(p.countryCode??'')&&p.lat>=45&&p.lat<=55&&p.lng>=-2&&p.lng<=20;
 const regional=!!dest&&!!origin&&central(dest)&&central(origin)&&km!==null&&km<650;
 const mode:JourneyMode=preference.mode!=='auto'?preference.mode:selectedFlight?'flight':regional?(trip.adults>=3?'car':'train'):'auto';
 const provisional=preference.mode==='auto'&&!selectedFlight;
 const title=mode==='car'?(provisional?'Car is a strong option for this group':'Car / rental-car plan'):mode==='train'?'Compare rail for this regional journey':mode==='flight'?'Plan around your flight':mode==='bus'?'Plan around coach travel':'Compare transport before choosing';
 const reason=mode==='car'&&!regional?'You selected car travel. Confirm a drivable route, ferry needs, pickup access and complete group cost before relying on timing.':mode==='car'?`${trip.adults} travellers can share one vehicle on this regional journey. Compare the full rental, fuel, toll and parking total against rail; car is not yet proven cheapest.`:mode==='train'?'City-centre rail can avoid airport transfers and destination parking. Check dated fares and timetables.':'Use actual schedules and complete group prices to choose your transport.';
 return {mode,title,reason,provisional,distanceKm:km===null?null:Math.round(km),estimatedDriveMinutes:km===null?null:Math.ceil(km*1.3/75*60+45),note:'Initial advice uses geography and party size, not a live road route or quote. Confirm route availability, driving eligibility, insurance and cross-border rules.'};
}
