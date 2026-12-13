import type { AppContext } from '../context.ts';

export async function launchReadiness(ctx:AppContext) {
  const c=ctx.cfg;
  const hb=(await ctx.db.query<{value:{at:string}}>("SELECT value FROM kv_state WHERE key='worker:independent'")).rows[0]?.value.at;
  const independent=!!(c.launch.independentWorker&&hb&&ctx.now().getTime()-Date.parse(hb)<5*60000);
  const checks=[
    {key:'operator',ok:!!(c.launch.operatorName&&c.launch.operatorAddress&&c.launch.supportEmail),detail:'Set the business identity, address and support contact.'},
    {key:'policies',ok:c.launch.policiesApproved,detail:'Review public privacy, service terms and refund information for your actual business.'},
    {key:'weather',ok:!!c.openMeteo.apiKey,detail:'Commercial weather access needs a licensed API key; the non-commercial free tier is disabled in commercial mode.'},
    {key:'scheduler',ok:independent,detail:'Independent worker must be enabled and have a heartbeat within 5 minutes. An in-process worker on sleeping hosting is best effort.'},
    {key:'email',ok:!!(c.email.brevoApiKey||c.email.resendApiKey)&&!c.email.logOnly,detail:'Configure real transactional email; run the email self-test and confirm receipt.'},
  ];
  return {commercialMode:c.launch.commercial,checks,ready:checks.every(x=>x.ok),independentWorkerLastSeen:hb??null,
    limits:['Configuration checks are not a security audit or proof of customer delivery.','Gmail OAuth, seller checkout and real reminder receipt still need authenticated live tests.']};
}
export function publicService(ctx:AppContext) {
  const c=ctx.cfg;
  return { beta:true, operator:c.launch.operatorName??null,address:c.launch.operatorAddress??null,supportEmail:c.launch.supportEmail??null,
    policiesApproved:c.launch.policiesApproved,refundPolicy:c.commerce.refundPolicy??null,commercial:c.launch.commercial,
    retention:c.retentionDays,reviewPrice:{amount:c.commerce.reviewPriceCents/100,currency:'EUR'},
    commerceEnabled:c.commerce.enabled,
    remindersBestEffort:!c.launch.independentWorker,
    partners:{booking:!!approvedPartner(c.commerce.bookingUrl,'booking'),viator:!!approvedPartner(c.commerce.viatorUrl,'viator')} };
}
export function approvedPartner(url:string|undefined,partner:'booking'|'viator') {
  if(!url)return null;
  try {const u=new URL(url);const domain=partner==='booking'?'booking.com':'viator.com';
    return u.protocol==='https:'&&!u.username&&!u.password&&(u.hostname===domain||u.hostname.endsWith('.'+domain))?u.href:null;
  }catch{return null;}
}
