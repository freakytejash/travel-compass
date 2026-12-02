import { get, post } from '../api.ts';
import { extLink, fmtDate, fmtMoney, h, hrs, replace, toast } from '../dom.ts';
import { badge, errorBox, field, loading } from '../components.ts';
import { drivingCost, MODE_LABEL, rankTransport, type TransportOption } from '../../shared/transport.ts';
export async function transportTab(c:{id:string;root:HTMLElement;alive:()=>boolean}) {
  try {
    const data=await get(`/api/trips/${c.id}/transport`);if(!c.alive())return;
    if(!data.legs.length){replace(c.root,h('section',{class:'panel'},h('h2',null,'Compare every way to travel'),h('p',null,'Add your origin, dates and destination on the Itinerary tab first.')));return;}
    let result:any=null;let busy=false;
    const out=h('div',{'aria-live':'polite'});
    const leg=h('select',{'aria-label':'Journey leg'},...data.legs.map((l:any,n:number)=>h('option',{value:n},`${l.label}: ${l.from.name} → ${l.to.name} · ${fmtDate(l.date)}`)));
    const time=h('input',{type:'time',value:'09:00'});
    const priority=h('select',{},h('option',{value:'balanced'},'Best value'),h('option',{value:'cheapest'},'Lowest priced estimate'),h('option',{value:'fastest'},'Fastest'));
    const value=h('input',{type:'number',min:0,max:10000,value:10});
    const costs=[['Fuel use (litres / 100 km)',6.5],['Fuel price per litre',data.trip.currency==='EUR'?1.8:0],['Tolls / ferries for this leg',0],['Parking for this leg',0],['Rental charge for this leg (0 for own car)',0]] as const;
    const inputs=costs.map(([label,def])=>({label,input:h('input',{type:'number',min:0,max:100000,step:'0.01',value:def})}));
    const carEnabled=h('input',{type:'checkbox'});
    const render=()=>{
      if(!result)return;
      const numbers=inputs.map(x=>Number(x.input.value));
      const valid=carEnabled.checked && inputs.every(x=>x.input.value.trim()!==''&&Number.isFinite(Number(x.input.value))&&Number(x.input.value)>=0) && numbers[0]>0 && numbers[1]>0;
      const options:TransportOption[]=result.options.map((o:TransportOption)=>o.mode==='car'?{...o,groupPrice:valid&&o.distanceKm!==null?drivingCost(o.distanceKm,{fuelPer100Km:numbers[0],fuelPrice:numbers[1],tolls:numbers[2],parking:numbers[3],rentalTotal:numbers[4]}):null,priceBasis:valid?'Estimated group fuel + entered tolls/ferries, parking and rental charge. Insurance, deposits and vehicle wear excluded.':'Confirm the car-cost assumptions above to include driving in price comparisons.'}:o);
      const ranking=rankTransport(options,data.trip.currency,priority.value as any,Math.max(0,Number(value.value)||0));
      const chosen=data.legs[Number(leg.value)];
      const rentalUrl=`https://www.kayak.com/cars/${encodeURIComponent(chosen.from.iata??chosen.from.name)}/${chosen.date}/${data.trip.endDate}?sort=price_a`;
      replace(out,h('div',{class:'notice info'},h('strong',null,ranking.explanation),ranking.incomplete?h('p',{class:'small'},'Some prices are missing or in another currency. The price recommendation excludes those options; fastest still considers them.'):null),
        h('p',{class:'small muted'},`Retrieved ${new Date(result.retrievedAt).toLocaleString()}${result.cached?' · cached':''}. Departure requested at ${time.value} in ${chosen.from.timeZone}.`),
        h('div',{class:'offer-grid'},...options.sort((a,b)=>(a.id===ranking.recommendedId?-1:b.id===ranking.recommendedId?1:a.minutes-b.minutes)).map(o=>h('article',{class:`offer ${o.id===ranking.recommendedId?'recommended':''}`},h('div',{class:'row'},badge(MODE_LABEL[o.mode],'info'),o.id===ranking.recommendedId?badge('Suggested','ok'):null,o.id===ranking.cheapestId?badge('Lowest priced estimate','ok'):null,o.id===ranking.fastestId?badge('Fastest','info'):null),h('h3',null,o.title),h('p',{class:'price'},o.groupPrice===null?'Price unavailable':fmtMoney(o.groupPrice,o.currency)),h('p',null,`${hrs(o.minutes)}${o.distanceKm!==null?` · ${Math.round(o.distanceKm)} km`:''} · ${data.trip.adults} traveller(s) · one way`),h('p',{class:'small'},o.priceBasis),h('details',null,h('summary',null,'Route details'),h('ul',null,...o.details.map(s=>h('li',null,s)))),h('div',{class:'actions'},extLink(o.link,o.mode==='flight'?'Check flight & book':'Directions / timetable'),o.mode==='car'?extLink(rentalUrl,'Compare rental cars'):extLink(`https://www.google.com/search?${new URLSearchParams({q:`${o.mode==='mixed'?'train bus':o.mode} tickets ${chosen.from.name} to ${chosen.to.name} ${chosen.date} ${data.trip.adults} adults`})}`,'Check tickets'))))),
        h('ul',{class:'small'},...result.checks.map((check:any)=>h('li',null,`${check.mode}: ${check.status} — ${check.note}`))));
    };
    const search=h('button',{class:'primary',on:{click:async()=>{
      if(busy)return;busy=true;search.disabled=true;leg.disabled=true;time.disabled=true;replace(out,loading('Comparing flights, rail, buses and driving…'));
      try{result=await post(`/api/trips/${c.id}/transport`,{legIndex:Number(leg.value),time:time.value});if(c.alive())render();}catch(e){if(c.alive())replace(out,errorBox(e));}finally{busy=false;search.disabled=false;leg.disabled=false;time.disabled=false;}
    }}},'Compare all transport options');
    leg.addEventListener('change',()=>{result=null;replace(out);});time.addEventListener('change',()=>{result=null;replace(out);});
    for(const input of [priority,value,carEnabled,...inputs.map(x=>x.input)])input.addEventListener('change',render);
    replace(c.root,h('section',{class:'panel'},h('h2',null,'Every way to get there'),h('p',{class:'lede'},'Compare flights, trains, buses and cars before deciding how to travel.'),h('p',{class:'hint'},data.note),
      h('div',{class:'grid2'},field('Journey',leg),field('Departure time (origin local time)',time),field('Recommend by',priority),field(`Value of travel time (${data.trip.currency} per group-hour)`,value)),
      h('details',null,h('summary',null,'Car / rental-car cost assumptions'),h('p',{class:'small'},`Enter costs in ${data.trip.currency}. These are planning assumptions, not rental quotes. Include cross-border charges and ferry costs where applicable. Route existence does not guarantee rental availability.`),h('div',{class:'grid3'},...inputs.map(x=>field(x.label,x.input))),h('label',{class:'check'},carEnabled,'Use these assumptions for the driving-cost estimate')),
      h('div',{class:'actions'},search),h('p',{class:'small muted'},'A recommendation compares returned options only. Recheck schedules, luggage, transfers, restrictions and final prices before paying. Transit search can be unavailable outside published timetable dates.'),out));
  }catch(e){if(c.alive())replace(c.root,errorBox(e));}
}
