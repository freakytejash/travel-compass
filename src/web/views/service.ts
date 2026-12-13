import { get, post } from '../api.ts';
import { h, replace, fmtMoney, fmtDateTime } from '../dom.ts';
import { errorBox, field, loading } from '../components.ts';

export async function serviceView(root:HTMLElement,page:string) {
  replace(root,loading());
  try {
    const s=await get('/api/public/service');
    const contact=()=>s.supportEmail?h('a',{href:`mailto:${s.supportEmail}`},s.supportEmail):h('p',{class:'notice warn'},'Public support contact and operator identity are being configured. This is a limited beta; paid reviews are closed.');
    const identity=h('section',{class:'panel'},h('h2',null,'Who operates this service'),h('p',null,s.operator??'Travel Compass · limited beta'),s.address?h('p',null,s.address):null,contact(),
      !s.policiesApproved?h('p',{class:'hint'},'Operational information for the beta. Business policy review is pending; this page is not a claim of legal certification.'):null);
    const privacy=h('section',{class:'panel'},h('h2',null,'Privacy & your data'),
      h('p',null,'We save your account details, travel preferences, trips, sourced itinerary, selected offers, reservations and reminder preferences to provide the planner. Dietary notes and allergies are optional; enter only what you want used in planning.'),
      h('p',null,'Searches send the relevant destination, dates and party details to travel, maps and weather providers. When AI planning is configured, relevant preferences and research are sent to that provider. Payment details are entered on Stripe or the travel seller’s page, not stored by Travel Compass.'),
      h('p',null,'Gmail connection is optional and read-only. You authorize Google access separately. Import reads candidate reservation emails to extract booking details; imported records can require your review. Disconnect from Account to revoke access and choose whether to remove imports.'),
      h('p',null,'Reminder channels require verification and opt-in. Your phone/chat identifier and message details are shared with the chosen messaging service. Disconnect or opt out in Reminders. CallMeBot is for personal use and is disabled in commercial mode.'),
      h('p',null,`Your saved trips remain until you delete them or your account. Technical provider-usage records are retained for ${s.retention.providerUsage} days, error records ${s.retention.errorEvents} days and completed jobs ${s.retention.jobs} days. Traveller details collected for booking handoff are cleared after handoff or after two days by housekeeping. Cleanup runs when the worker is active.`),
      h('p',null,'Essential session cookies keep you signed in and protect requests. No advertising or analytics cookies are added by this release. Partner links record an aggregate outbound click without an account identifier; partner sites apply their own privacy and cookie choices.'),
      h('p',null,'Export your account data or permanently delete your account in Account. Deletion cancels queued jobs and removes owned travel data. Payment records, if paid reviews are enabled, are detached from your deleted account for financial record handling; Stripe retains its own records under its policy. Provider bookings are not cancelled by deleting your account.'),
      h('a',{href:'/account'},'Account export, connections & deletion'));
    const terms=h('section',{class:'panel'},h('h2',null,'Service limits & booking terms'),h('p',null,'Travel Compass provides planning suggestions and booking handoffs. The travel provider confirms availability, the final price, cancellation conditions and the actual reservation. Selecting or finalizing a plan does not buy a ticket, reserve a room or check you in for a flight.'),
      h('p',null,'Price rankings cover returned comparable quotes, not the whole market. User-entered quotes and car-cost estimates are labelled. Missing fares are excluded. Check every night, luggage, transfers, insurance, tolls, cross-border fees and taxes before paying.'),
      h('p',null,'Sources show retrieval or curated-check dates. A retrieved page does not confirm opening, vegetarian ingredients, trail safety, permits or same-day availability. Curated event research expires after seven days; venues require rechecking. Forecasts and typical historical weather are different and labelled.'),
      h('p',null,'Reminder jobs are stored, but service interruptions, sleeping hosting and messaging providers can delay them. “Sent” can mean gateway acceptance; delivery receipts depend on the provider. Keep independent calendar alarms and confirm critical departure times yourself.'),
      h('p',null,'Optional human reviews, when opened, cover a written review of your itinerary and booking shortlist. The reviewer can read the saved trip itinerary to deliver the review. They do not include travel purchases or a promise of the cheapest possible holiday. No paid offer is active until a price, operator, support contact and refund policy are configured.'),
      h('h3',null,'Paid-review refunds'),h('p',null,s.refundPolicy??'Paid reviews are not currently offered. A refund policy will be published before checkout opens.'));
    const support=h('section',{class:'panel'},h('h2',null,'Help & support'),h('p',null,'Include your trip title, the page/tab, what you expected and the error message. Never send passwords, API keys, card details or private verification links.'),contact(),h('a',{href:'/help'},'Step-by-step planning guide'),s.partnerLinksAvailable?h('div',null,h('h3',null,'Optional partner booking links'),h('p',null,'We may earn commission on eligible bookings through these links. Commission does not change itinerary rankings. These open the configured partner page; check dates and party details there.'),s.partners.booking?h('a',{href:'/api/partners/booking',target:'_blank',rel:'sponsored noopener noreferrer'},'Accommodation partner'):null,s.partners.viator?h('a',{href:'/api/partners/viator',target:'_blank',rel:'sponsored noopener noreferrer'},'Activities partner'):null):null);
    replace(root,h('div',{class:'page narrow'},h('p',{class:'eyebrow'},'Travel Compass · beta information'),h('h1',null,page==='/privacy'?'Privacy & data':page==='/terms'?'Service terms & limits':'About & support'),identity,page==='/privacy'?privacy:page==='/terms'?terms:support,
      h('div',{class:'actions'},h('a',{href:'/privacy'},'Privacy'),h('a',{href:'/terms'},'Service terms'),h('a',{href:'/support'},'Support'),h('a',{href:'/review'},'Optional itinerary review'))));
  }catch(e){replace(root,errorBox(e));}
}
export async function reviewView(root:HTMLElement) {
  replace(root,loading());
  try {
    const [s,orders,trips]=await Promise.all([get('/api/public/service'),get('/api/review-orders'),get('/api/trips')]);
    const selected=new URLSearchParams(location.search).get('trip');
    const trip=h('select',{},...trips.map((t:any)=>h('option',{value:t.id,selected:t.id===selected},t.title)));
    const ack=h('input',{type:'checkbox'}),msg=h('div',{'aria-live':'polite'});
    const buy=h('button',{class:'primary',disabled:!s.reviewsAvailable||!trips.length,on:{click:async()=>{
      if(!ack.checked){replace(msg,h('p',{class:'notice warn'},'Review the price, service terms and refund information, then tick the acknowledgement.'));return;}
      buy.disabled=true;
      try{const r=await post(`/api/trips/${trip.value}/review-checkout`);location.assign(r.url);}catch(e){replace(msg,errorBox(e));buy.disabled=false;}
    }}},`Continue to secure checkout · ${fmtMoney(s.reviewPrice.amount,'EUR')}`);
    replace(root,h('div',{class:'page narrow'},h('h1',null,'A second look at your itinerary'),h('p',{class:'lede'},'An optional human review of your route, timing, vegetarian choices and booking shortlist. Your free planner stays available.'),
      !s.reviewsAvailable?h('p',{class:'notice info'},'Paid reviews are not open yet. You can keep planning and using your saved trips for free.'):h('section',{class:'panel'},field('Trip to review',trip),h('p',null,s.refundPolicy),h('p',null,`Price: ${fmtMoney(s.reviewPrice.amount,'EUR')}. Travel purchases are separate.`),h('a',{href:'/terms'},'Service terms & refunds'),h('label',{class:'check'},ack,'I have reviewed the service description, price and refund information.'),buy,msg),
      h('h2',null,'Your review orders'),...orders.map((o:any)=>h('article',{class:'panel'},h('strong',null,`${o.state} · ${fmtMoney(o.amount_cents/100,o.currency)}`),h('p',{class:'small'},`Updated ${fmtDateTime(o.updated_at)}. A checkout return does not confirm payment; status changes after provider verification.`),o.review_note?h('p',{class:'review-note'},o.review_note):null)),orders.length?null:h('p',null,'No review orders.')));
  }catch(e){replace(root,errorBox(e));}
}
