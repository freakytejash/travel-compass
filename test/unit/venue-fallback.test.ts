import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wikivoyageListings,WikivoyagePlaces} from '../../src/server/integrations/wikivoyagePlaces.ts';
import {OsmPlaces} from '../../src/server/integrations/osm.ts';
import {setFetch} from '../../src/server/integrations/http.ts';
const text='{{see | name=[[Old Hall|Historic Hall]] | lat=48.58 | long=7.74 | address=1 Market Street | content=An old building. | lastedit=2024-01-01 }}\n{{eat|name=Garden Café|lat=48.581|long=7.741|content=Vegetarian dishes available.}}\n{{see|name=Invalid|lat=999|long=1}}\n{{listing|name=Ticket Office|lat=48.58|long=7.74}}\n{{see|name=No coordinates}}';
const response=()=>new Response(JSON.stringify({query:{pages:[{title:'Strasbourg',revisions:[{slots:{main:{content:text}}}]}]}}));
test('Wikivoyage listings require real names and valid coordinates; unknown facts stay unknown',()=>{
 const p=wikivoyageListings(text,'https://en.wikivoyage.org/wiki/Strasbourg');assert.equal(p.length,2);assert.equal(p[0].name,'Historic Hall');assert.equal(p[0].weekdayDescriptions,null);assert.equal(p[0].rating,null);assert.equal(p[0].servesVegetarianFood,null);assert.equal(p[1].servesVegetarianFood,true);assert.match(p[0].summary!,/verify opening hours/);assert.ok(p[0].attributions.includes('https://en.wikivoyage.org/wiki/Strasbourg'));
});
test('fallback listings cache the source page, separate food from sights, and never invent hikes',async()=>{
 let calls=0;setFetch((async()=>{calls++;return response();}) as typeof fetch);
 try{const p=new WikivoyagePlaces('TravelCompass test');const opts={near:{lat:48.58,lng:7.74,radiusM:8000}};assert.equal((await p.textSearch('top sights in Strasbourg',opts))[0].name,'Historic Hall');assert.equal((await p.textSearch('vegetarian restaurant in Strasbourg',opts))[0].name,'Garden Café');assert.deepEqual(await p.textSearch('hiking trail near Strasbourg',opts),[]);assert.equal(calls,1);}finally{setFetch((...a)=>fetch(...a));}
});
test('Overpass falls back to another instance once, without retrying a failed host',async()=>{
 const urls:string[]=[];setFetch((async(u:any)=>{urls.push(String(u));return String(u).includes('primary.example')?new Response('unavailable',{status:503}):new Response(JSON.stringify({elements:[{type:'node',id:1,lat:48.58,lon:7.74,tags:{name:'Museum',tourism:'museum'}}]}));}) as typeof fetch);
 try{const p=new OsmPlaces('https://primary.example/api/interpreter','TravelCompass test');const rows=await p.textSearch('top sights in Strasbourg',{near:{lat:48.58,lng:7.74,radiusM:8000}});assert.equal(rows[0].name,'Museum');assert.equal(urls.length,2);assert.ok(urls[1].includes('private.coffee'));}finally{setFetch((...a)=>fetch(...a));}
});
test('when map instances fail, a sourced travel-guide listing still reaches the planner',async()=>{
 let wikiCalls=0;setFetch((async(u:any)=>{if(String(u).includes('wikivoyage.org')){wikiCalls++;return response();}return new Response('unavailable',{status:503});}) as typeof fetch);
 try{const p=new OsmPlaces('https://primary.example/api/interpreter','TravelCompass test');const rows=await p.textSearch('top sights in Strasbourg',{near:{lat:48.58,lng:7.74,radiusM:8000}});assert.equal(rows[0].name,'Historic Hall');assert.match(rows[0].placeId,/^wikivoyage:/);assert.equal(wikiCalls,1);}finally{setFetch((...a)=>fetch(...a));}
});
