// Optional human-review orders. Disabled until the owner configures approved commercial services.
// Card entry happens on Stripe; a browser return URL never grants paid status.
import crypto from 'node:crypto';
import type { AppContext } from '../context.ts';
import { HttpError } from '../http/core.ts';
import { requestJson } from '../integrations/http.ts';
import { getOwnedTrip } from './trips.ts';
import { launchReadiness } from './launch.ts';
import { timingSafeEqualStr } from '../secrets.ts';

export async function commerceAvailable(ctx:AppContext) {
  const c=ctx.cfg;
  return c.launch.commercial&&c.commerce.enabled&&!!c.commerce.stripeKey&&!!c.commerce.webhookSecret&&!!c.commerce.refundPolicy&&(await launchReadiness(ctx)).ready;
}
function stripe(ctx:AppContext,path:string,body?:URLSearchParams,idempotencyKey?:string) {
  return requestJson<any>(`https://api.stripe.com/v1/${path}`,{provider:'stripe',operation:body?'checkout.create':'checkout.verify',method:body?'POST':'GET',body,
    headers:{Authorization:`Bearer ${ctx.cfg.commerce.stripeKey}`,'Stripe-Version':'2026-11-18.endive',...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{})},retries:0});
}
export async function createReviewCheckout(ctx:AppContext,userId:string,tripId:string) {
  if(!await commerceAvailable(ctx))throw new HttpError(503,'commerce_unavailable','Paid reviews are not open yet. Free trip planning remains available.');
  await getOwnedTrip(ctx,userId,tripId);
  const cents=ctx.cfg.commerce.reviewPriceCents;
  if(!Number.isInteger(cents)||cents<100||cents>100000)throw new HttpError(503,'commerce_unavailable','Review pricing is not configured.');
  // One transaction serializes concurrent clicks. The Stripe idempotency key is the persisted order id.
  const order=await ctx.db.tx(async q=>{
    await q.query('SELECT id FROM trips WHERE id=$1 FOR UPDATE',[tripId]);
    const existing=(await q.query<any>("SELECT * FROM plan_orders WHERE user_id=$1 AND trip_id=$2 AND state<>'refunded' ORDER BY created_at DESC LIMIT 1",[userId,tripId])).rows[0];
    if(existing&&existing.state!=='pending')throw new HttpError(409,'already_purchased','A review has already been purchased for this trip.');
    if(existing&&(!existing.checkout_expires_at||new Date(existing.checkout_expires_at)>ctx.now()))return existing;
    return (await q.query<any>('INSERT INTO plan_orders(user_id,trip_id,amount_cents) VALUES($1,$2,$3) RETURNING *',[userId,tripId,cents])).rows[0];
  });
  if(order.checkout_url)return {url:order.checkout_url,orderId:order.id};
  const form=new URLSearchParams({mode:'payment','line_items[0][price_data][currency]':'eur','line_items[0][price_data][unit_amount]':String(order.amount_cents),
    'line_items[0][price_data][product_data][name]':'Travel Compass — human itinerary review','line_items[0][quantity]':'1',
    client_reference_id:order.id,'metadata[order_id]':order.id,'payment_intent_data[metadata][order_id]':order.id,
    success_url:`${ctx.cfg.appUrl}/review?trip=${tripId}&payment=processing`,cancel_url:`${ctx.cfg.appUrl}/review?trip=${tripId}&payment=cancelled`});
  const session=await stripe(ctx,'checkout/sessions',form,`review:${order.id}`);
  if(session.livemode!==ctx.cfg.commerce.live||!/^https:\/\/checkout\.stripe\.com\//.test(session.url??''))throw new HttpError(502,'checkout_invalid','Checkout could not be verified. No paid access has been granted.');
  await ctx.db.query('UPDATE plan_orders SET stripe_session_id=$2,checkout_url=$3,checkout_expires_at=$4,updated_at=now() WHERE id=$1',[order.id,session.id,session.url,new Date(session.expires_at*1000)]);
  return {url:session.url,orderId:order.id};
}
export function verifyStripeSignature(raw:Buffer,signature:string,secret:string,now:Date) {
  const parts=signature.split(',').map(p=>p.split('='));
  const time=parts.find(([k])=>k==='t')?.[1];
  if(!time||!/^\d+$/.test(time)||Math.abs(now.getTime()/1000-Number(time))>300)return false;
  const expected=crypto.createHmac('sha256',secret).update(time+'.').update(raw).digest('hex');
  return parts.some(([k,v])=>k==='v1'&&!!v&&timingSafeEqualStr(v,expected));
}
export async function stripeWebhook(ctx:AppContext,raw:Buffer,signature:string) {
  if(!ctx.cfg.commerce.webhookSecret||!verifyStripeSignature(raw,signature,ctx.cfg.commerce.webhookSecret,ctx.now()))throw new HttpError(401,'invalid_signature','Invalid payment signature.');
  let event:any;try{event=JSON.parse(raw.toString('utf8'));}catch{throw new HttpError(400,'invalid_json','Malformed payment event.');}
  if(event.livemode!==ctx.cfg.commerce.live)throw new HttpError(400,'wrong_mode','Payment mode mismatch.');
  if(!['checkout.session.completed','checkout.session.async_payment_succeeded','charge.refunded'].includes(event.type))return {received:true};
  if(event.type==='charge.refunded') {
    const charge=event.data.object;
    // Revoke the review entitlement even for partial refunds, and never let a late paid event restore it.
    if(Number(charge.amount_refunded)>0&&typeof charge.payment_intent==='string')await ctx.db.query("UPDATE plan_orders SET state='refunded',review_note=NULL,updated_at=now() WHERE payment_intent_id=$1",[charge.payment_intent]);
    return {received:true};
  }
  const session=await stripe(ctx,`checkout/sessions/${encodeURIComponent(event.data.object.id)}`);
  if(session.livemode!==ctx.cfg.commerce.live||session.mode!=='payment'||session.payment_status!=='paid')return {received:true};
  await ctx.db.tx(async q=>{
    const order=(await q.query<any>('SELECT * FROM plan_orders WHERE id=$1 FOR UPDATE',[session.client_reference_id])).rows[0];
    if(!order||order.stripe_session_id!==session.id||order.amount_cents!==session.amount_total||order.currency!==session.currency)throw new HttpError(400,'payment_mismatch','Payment does not match the saved order.');
    // Verify the payment intent too: a refund webhook can arrive before checkout completion.
    const intent=typeof session.payment_intent==='string'?session.payment_intent:null;
    if(!intent)throw new HttpError(400,'payment_mismatch','Payment intent missing.');
    const payment=await stripe(ctx,`payment_intents/${encodeURIComponent(intent)}?expand[]=latest_charge`);
    const refunded=Number(payment.latest_charge?.amount_refunded)>0;
    if(payment.status!=='succeeded'||payment.amount_received!==order.amount_cents||payment.currency!==order.currency||payment.livemode!==ctx.cfg.commerce.live)throw new HttpError(400,'payment_mismatch','Payment intent is not complete.');
    await q.query("UPDATE plan_orders SET payment_intent_id=$2,state=CASE WHEN state='refunded' OR $3 THEN 'refunded' WHEN state='pending' THEN 'paid' ELSE state END,updated_at=now() WHERE id=$1",[order.id,intent,refunded]);
  });
  return {received:true};
}
export async function reviewOrders(ctx:AppContext,userId:string) {
  return (await ctx.db.query('SELECT id,trip_id,state,amount_cents,currency,review_note,created_at,updated_at FROM plan_orders WHERE user_id=$1 ORDER BY created_at DESC',[userId])).rows;
}
export async function fulfillReview(ctx:AppContext,id:string,note:string) {
  const row=await ctx.db.query("UPDATE plan_orders SET state='delivered',review_note=$2,updated_at=now() WHERE id=$1 AND state IN ('paid','reviewing') RETURNING id",[id,note]);
  if(!row.rows.length)throw new HttpError(409,'invalid_order','Only paid, unrefunded orders can be delivered.');
  return {ok:true};
}
