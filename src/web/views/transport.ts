import { isBrusselsPrague, PRAGUE_ROAD } from '../../shared/prague.ts';
import { del, get, post } from '../api.ts';
import { extLink, fmtDate, fmtMoney, h, hrs, replace } from '../dom.ts';
import { badge, errorBox, field, loading } from '../components.ts';
import { drivingCost, MODE_LABEL, rankTransport, type TransportOption } from '../../shared/transport.ts';

export async function transportTab(c:{id:string;root:HTMLElement;alive:()=>boolean}) {
  try {
    const data=await get(`/api/trips/${c.id}/transport`); if(!c.alive())return;
    if(!data.legs.length){replace(c.root,h('section',{class:'panel'},h('h2',null,'Compare every way to travel'),h('p',null,'Add your origin, dates and destination on the Itinerary tab first.')));return;}
    let result:any=null,busy=false;
    const quotes=new Map<string,any>();
    const loadQuotes=()=>{quotes.clear();for(const option of result?.options??[]){const q=result.quotes?.find((q:any)=>q.optionKey===option.quoteKey);if(q)quotes.set(option.id,q);}};
    const out=h('div',{'aria-live':'polite'});
    const preview=h('div');
    const leg=h('select',{'aria-label':'Journey leg'},...data.legs.map((l:any,n:number)=>h('option',{value:n},`${l.label}: ${l.from.name} → ${l.to.name} · ${fmtDate(l.date)}`)));
    const time=h('input',{type:'time',value:'09:00'});
    const priority=h('select',{},h('option',{value:'balanced'},'Balance known cost and time'),h('option',{value:'cheapest'},'Compare known prices'),h('option',{value:'fastest'},'Fastest journey'));
    const timeValue=h('input',{type:'number',min:0,max:10000,value:10});
    const ownership=h('select',{},h('option',{value:'rental'},'I need to rent a car'),h('option',{value:'own'},'I will use my own car'));
    const costs=[['Fuel use (litres / 100 km)',6.5],['Fuel price per litre',data.trip.currency==='EUR'?1.8:0],['Tolls / ferries for this leg',0],['Parking for this leg',0],['Rental charge allocated to this leg','']] as const;
    const inputs=costs.map(([label,def])=>({label,input:h('input',{type:'number',min:0,max:100000,step:'0.01',value:def})}));
    const carEnabled=h('input',{type:'checkbox'});
    const carStatus=h('p',{class:'hint','aria-live':'polite'});
    const carBox=h('details',{},h('summary',null,'Set up a car-cost estimate'),field('Car ownership',ownership),
      h('p',{class:'small'},`Example fuel values are prefilled; confirm them. Enter costs in ${data.trip.currency} for the whole group, one way. Rental prices are not fetched here. Get a dated quote first, then allocate its cost across your journey legs without counting it twice.`),
      h('div',{class:'grid3'},...inputs.map(x=>field(x.label,x.input))),h('label',{class:'check'},carEnabled,'I have checked these costs for this journey and date'),carStatus,
      h('a',{href:`/trips/${c.id}?tab=plan`},'Find rental pickup branches in Smart trip briefing'));
    const carState=()=>{
      inputs[4].input.disabled=ownership.value==='own';
      const numbers=inputs.map(x=>x.input.value.trim()===''?NaN:Number(x.input.value));
      if(ownership.value==='own')numbers[4]=0;
      const numeric=numbers.every(n=>Number.isFinite(n)&&n>=0)&&numbers[0]>0&&numbers[1]>0;
      const rentalOK=ownership.value==='own'||numbers[4]>0;
      const valid=carEnabled.checked&&numeric&&rentalOK;
      carStatus.textContent=!carEnabled.checked?'Car cost is excluded until you tick the confirmation box.'
        :!numeric||!rentalOK?'Enter valid fuel values and costs. A rental car needs a positive rental charge; choose own car only when no rental is needed.'
        :'Car estimate enabled. Check insurance, mileage, cross-border fees, tolls and parking before booking.';
      return {valid,numbers};
    };
    const render=()=>{
      const {valid,numbers}=carState();if(!result)return;
      const chosen=data.legs[Number(leg.value)];
      const roadModes = new Set(['car', 'rental']);
      const options:TransportOption[]=result.options.flatMap((o:TransportOption)=>{
        if(o.mode==='car') {
          const estimate = (rentalTotal: number) => valid && o.distanceKm !== null
            ? drivingCost(o.distanceKm, { fuelPer100Km: numbers[0], fuelPrice: numbers[1], tolls: numbers[2], parking: numbers[3], rentalTotal }) : null;
          const own = { ...o, title: 'Drive your car', groupPrice: estimate(0),
            priceBasis: 'Planning estimate using confirmed fuel, toll and parking assumptions. Vehicle wear is excluded.' };
          const buffer = chosen.label === 'Return' ? PRAGUE_ROAD.returnsMinutes : chosen.label === 'Outbound' ? PRAGUE_ROAD.pickupMinutes : 0;
          const rental = { ...o, id: `${o.id}:rental`, mode: 'rental' as const, title: 'Rental car', minutes: o.minutes + buffer,
            groupPrice: ownership.value === 'rental' ? estimate(numbers[4]) : null,
            priceBasis: 'Planning estimate with an entered hire charge. Confirm the full rental quote, cross-border fees, insurance, mileage and deposit.',
            details: [...o.details, ...(buffer ? [`Includes a ${buffer}-minute ${chosen.label === 'Return' ? 'rental drop-off' : 'pickup'} allowance.`] : [])] };
          return ownership.value==='rental'?[rental]:[own];
        }
        return [quotes.has(o.id)&&!quotes.get(o.id).expired?{...o,groupPrice:quotes.get(o.id).amount,currency:data.trip.currency,estimated:true,priceBasis:'Group total entered by you for this journey. Reconfirm exact dates, traveller count and final operator price.'}:o];
      });
      const ranking=rankTransport(options,data.trip.currency,priority.value as any,Math.max(0,Number(timeValue.value)||0));
      const origin=data.trip.origin;
      const rentalUrl=`https://www.kayak.com/cars/${encodeURIComponent(origin?.cityName??origin?.name??chosen.from.name)}/${data.trip.startDate}/${data.trip.endDate}?sort=price_a`;
      const card=(o:TransportOption)=>{
        const missing=o.groupPrice===null||o.currency!==data.trip.currency;
        let quoteControl:HTMLElement|null=null;
        const road = roadModes.has(o.mode);
        if(!road){
          const input=h('input',{type:'number',min:0,step:'0.01',value:quotes.has(o.id)?quotes.get(o.id).amount:'',placeholder:'Enter a checked group quote'});
          input.addEventListener('input',()=>input.setCustomValidity(''));
          const source=h('input',{type:'url',placeholder:'https://operator.example/quote',value:quotes.get(o.id)?.sourceUrl??''});
          quoteControl=h('details',{},h('summary',null,'Add or update a quote from the operator'),field('Public operator quote URL (no private tokens)',source),field(`Total for ${data.trip.adults} travellers, one way (${data.trip.currency})`,input),
            h('p',{class:'hint'},'Check tickets below, select the exact date/time and all travellers, then enter the final group total and public operator URL. Saved quotes are used only for the same journey, party and currency. They expire after 24 hours; provider prices may change sooner.'),
            h('button',{class:'secondary small',on:{click:async()=>{const n=Number(input.value);if(input.value.trim()===''||!Number.isFinite(n)||n<0){input.setCustomValidity('Enter a non-negative group total.');input.reportValidity();return;}try{result.quotes=await post(`/api/trips/${c.id}/transport/quotes`,{legIndex:Number(leg.value),time:time.value,optionId:o.id,amount:n,sourceUrl:source.value});if(c.alive()){loadQuotes();render();}}catch(e){if(c.alive())input.setCustomValidity((e as Error).message);input.reportValidity();}}}},'Save this checked group quote'),
            quotes.has(o.id)?h('button',{class:'ghost small',on:{click:async()=>{try{await del(`/api/trips/${c.id}/transport/quotes/${quotes.get(o.id).id}`);quotes.delete(o.id);result.quotes=result.quotes.filter((q:any)=>q.optionKey!==(o as any).quoteKey);if(c.alive())render();}catch(e){if(c.alive())replace(out,errorBox(e));}}}},'Remove my quote'):null);
        }
        return h('article',{class:`offer ${o.id===ranking.recommendedId?'recommended':''}`},
          h('div',{class:'row'},badge(MODE_LABEL[o.mode],'info'),o.groupPrice!==null?badge(road?'Cost estimate':quotes.has(o.id)&&!quotes.get(o.id).expired?'Entered by you':o.estimated?'Indicative provider fare':'Provider quote','info'):null,o.id===ranking.recommendedId&&priority.value!=='fastest'?badge('Suggested among returned options','ok'):null,
            o.id===ranking.cheapestId?badge(ranking.incomplete?'Lowest known quote':'Lowest priced estimate','info'):null,o.id===ranking.fastestId?badge('Shortest returned duration','info'):null),
          h('h3',null,o.title),quotes.has(o.id)?h('p',{class:'small'},`Your quote checked ${new Date(quotes.get(o.id).checkedAt).toLocaleString()} · ${quotes.get(o.id).expired?'Expired — excluded from ranking':`recheck by ${new Date(quotes.get(o.id).expiresAt).toLocaleString()}`}`,extLink(quotes.get(o.id).sourceUrl,'Quote source')):null,h('p',{class:'price'},o.groupPrice===null?(road?'Estimate not set up':'Fare not supplied'):fmtMoney(o.groupPrice,o.currency)),
          h('p',null,`${hrs(o.minutes)}${o.distanceKm!==null?` · ${Math.round(o.distanceKm)} km`:''} · ${data.trip.adults} traveller(s) · one way`),h('p',{class:'small'},o.priceBasis),
          missing?h('p',{class:'notice warn'},road?'Confirm cost assumptions below. The rental estimate needs a dated hire charge.':o.currency!==data.trip.currency?'This fare uses another currency. Enter a checked group quote in your trip currency to compare.':'Route found, but the route provider did not return a fare. Open Check tickets and add the operator’s group quote.'):null,
          road&&o.groupPrice!==null&&o.distanceKm!==null?h('p',{class:'small'},`Fuel ${fmtMoney(o.distanceKm/100*numbers[0]*numbers[1],data.trip.currency)} + tolls/ferries ${fmtMoney(numbers[2],data.trip.currency)} + parking ${fmtMoney(numbers[3],data.trip.currency)} + rental ${fmtMoney(o.mode==='rental'?numbers[4]:0,data.trip.currency)}. This is one vehicle, not a per-person price.`):null,
          h('details',{},h('summary',null,'Route details, including walks and changes'),h('ul',null,...o.details.map(s=>h('li',null,s)))),
          h('div',{class:'actions'},extLink(o.link,o.mode==='flight'?'Check flight fares':'Directions / timetable'),
            road ? o.mode==='rental'?extLink(rentalUrl,'Compare rental cars'):null :extLink(`https://www.google.com/search?${new URLSearchParams({q:`${o.mode==='mixed'?'train bus':o.mode} tickets ${chosen.from.name} to ${chosen.to.name} ${chosen.date} ${data.trip.adults} adults`})}`,'Check tickets')),
          road?h('button',{class:'secondary small',on:{click:()=>{carBox.open=true;carBox.scrollIntoView({behavior:'smooth',block:'center'});ownership.focus();}}},'Set up driving estimate'):quoteControl);
      };
      replace(out,h('div',{class:`notice ${ranking.incomplete?'warn':'info'}`},h('strong',null,ranking.incomplete?'Price comparison incomplete':priority.value==='fastest'?'Time comparison':'Cost and time comparison'),h('p',null,ranking.explanation)),
        h('p',{class:'small muted'},`Price coverage: ${ranking.pricedCount}/${ranking.totalCount} returned options. User-entered quotes and vehicle estimates are labelled. Checkout prices may differ.`),
        h('p',{class:'small muted'},`Retrieved ${new Date(result.retrievedAt).toLocaleString()}${result.cached?' · cached':''}. Departure requested at ${time.value} in ${chosen.from.timeZone}.`),
        h('div',{class:'offer-grid'},...options.sort((a,b)=>(a.id===ranking.recommendedId?-1:b.id===ranking.recommendedId?1:a.minutes-b.minutes)).map(card)),
        h('details',{},h('summary',null,'Search coverage and unavailable services'),h('ul',{class:'small'},...result.checks.map((check:any)=>h('li',null,`${check.mode}: ${check.status} — ${check.note}`)))));
    };
    const search=h('button',{class:'primary',on:{click:async()=>{
      if(busy)return;busy=true;search.disabled=true;leg.disabled=true;time.disabled=true;replace(out,loading('Comparing flights, rail, buses and driving…'));
      try{result=await post(`/api/trips/${c.id}/transport`,{legIndex:Number(leg.value),time:time.value});if(c.alive()){loadQuotes();render();}}
      catch(e){if(c.alive())replace(out,h('p',{class:'notice warn'},'Live route or fare lookup is unavailable. Use the dated operator searches or the planning ranges shown above where available.'),errorBox(e));}finally{busy=false;search.disabled=false;leg.disabled=false;time.disabled=false;}
    }}},'Compare all transport options');
    const planningRanges=()=>{
      const chosen=data.legs[Number(leg.value)];
      if (!isBrusselsPrague(chosen.from, chosen.to)) { replace(preview); return; }
      const range = ([low,high]: number[]) => `${hrs(low)}–${hrs(high)}`;
      const rental = chosen.label === 'Return' ? PRAGUE_ROAD.driveRange.map(minutes => minutes + PRAGUE_ROAD.returnsMinutes) : PRAGUE_ROAD.rentalRange;
      const days = Math.round((Date.parse(data.trip.endDate) - Date.parse(data.trip.startDate)) / 86_400_000) + 1;
      const fuel = [0.09, 0.16].map(rate => Math.round(PRAGUE_ROAD.distanceKm * 2 * rate / 5) * 5);
      replace(preview,h('section',{class:'notice info'},h('strong',null,'Brussels–Prague planning estimates'),
        h('p',null,'Use these one-way ranges while checking providers. The approximate 863 km road route includes time for breaks. Live prices depend on dated quotes.'),
        h('ul',null,...[['Drive your car',range(PRAGUE_ROAD.driveRange)],['Rental car',range(rental)],['Daytime train','11h 20m–13h 30m'],['Coach','12h 50m–15h 30m'],['Flight with airport transfers','4h–5h 30m']].map(([label,value])=>h('li',null,`${label} · ${value}`))),
        h('p',{class:'small'},`Round-trip vehicle cost estimates in EUR: €${fuel[0]}–€${fuel[1]} for fuel (6–8 L/100 km at €1.50–€2/L). For rental, add an illustrative €${days*40}–€${days*90} base hire for ${days} days. Check dated quotes, vignettes, parking, winter equipment and cross-border fees separately.`),
        extLink(PRAGUE_ROAD.source,'Route reference'), ' · ', extLink('https://www.europeansleeper.com/timetable','Direct night-train dates')));
    };
    const clear=()=>{result=null;quotes.clear();carEnabled.checked=false;carState();replace(out);planningRanges();};leg.addEventListener('change',clear);time.addEventListener('change',clear);
    for(const input of [priority,timeValue,ownership,carEnabled,...inputs.map(x=>x.input)])input.addEventListener('change',render);
    carState();
    planningRanges();
    replace(c.root,h('section',{class:'panel'},h('h2',null,'Every way to get there'),h('p',{class:'lede'},'Compare the journey time and the full cost for your group.'),h('a',{href:'/help'},'Full guide: how to plan, book and receive reminders'),
      h('details',{open:true},h('summary',null,'How to use transport comparison'),h('ol',{},
        h('li',null,'Choose a journey leg and departure time, then click Compare all transport options. Repeat for the return and any travel between destinations.'),
        h('li',null,'Train and bus routes may have no fare. Open Check tickets, choose your dates and all travellers, then add the group quote to that card.'),
        h('li',null,'For a car, choose own or rental car below. Confirm fuel values, enter tolls and parking, add your rental quote if needed, then tick the confirmation box. Changing costs recalculates without another search.'),
        h('li',null,'An incomplete price comparison cannot prove the best overall option. Lowest known quote means only the lowest price currently available here. Fastest compares duration, even when fares are missing.'),
        h('li',null,'Compare every one-way leg and all rental days. After deciding, save your travel preference in Smart trip briefing on the Itinerary tab, then regenerate the itinerary. Booking and payment take place on the operator site.'))),
      h('div',{class:'grid2'},field('Journey',leg),field('Departure time (origin local time)',time),field('Compare by',priority),field(`Value of travel time (${data.trip.currency} per group-hour)`,timeValue)),
      h('p',{class:'hint'},`Value of time is your planning preference, not an extra ticket charge. For example, ${data.trip.currency} 10 per hour adds 10 to the comparison score for every travel hour of the whole group.`),
      preview,carBox,h('div',{class:'actions'},search),h('p',{class:'small muted'},data.note),out));
  }catch(e){if(c.alive())replace(c.root,errorBox(e));}
}
