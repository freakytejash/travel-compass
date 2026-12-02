import {HttpError} from '../http/core.ts';
import type {AppContext} from '../context.ts';
import {getOwnedTrip} from './trips.ts';
import {DEFAULT_JOURNEY,type JourneyPreferences} from '../../shared/tripAdvice.ts';
export async function journeyPreferences(ctx:AppContext,tripId:string):Promise<JourneyPreferences>{
 const row=(await ctx.db.query<{value:JourneyPreferences}>('SELECT value FROM kv_state WHERE key=$1',[`journey:${tripId}`])).rows[0];return {...DEFAULT_JOURNEY,...row?.value};
}
export async function saveJourney(ctx:AppContext,userId:string,tripId:string,value:JourneyPreferences){
 const trip=await getOwnedTrip(ctx,userId,tripId);if(trip.planStatus==='generating')throw new HttpError(409,'planning_in_progress','Wait for itinerary generation to finish before changing transport.');
 await ctx.db.tx(async q=>{await q.query('INSERT INTO kv_state(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[`journey:${tripId}`,value]);await q.query(`UPDATE trips SET plan_status=CASE WHEN plan_status IN ('complete','incomplete') THEN 'incomplete' ELSE plan_status END,plan_message='Transport preference changed. Regenerate the itinerary to update travel times.',version=version+1,updated_at=now() WHERE id=$1 AND user_id=$2`,[tripId,userId]);});return {ok:true};
}
