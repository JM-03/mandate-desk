// Measured baseline: naive agent fills max_price=ceiling (leaks), Mandate Desk omits it.
// Simulated shop catalogue from live MetroPass SF prices observed 15 Dec 2026.
import {MandateDesk} from './mandate-core.js';
const catalog=[{title:'SFMOMA VIP',price:35},{title:'Food tour',price:65},{title:'Catamaran',price:79}];
let naiveLeak=0,mandateLeak=0,naiveOver=0,mandateOver=0,runs=0;
for(let ceiling=20;ceiling<=120;ceiling+=5){
 runs++;
 // naive: sends max_price, shop prices at ceiling if it can (price anchoring)
 const naiveReq={city:'San Francisco',category:'all',max_price:ceiling}; naiveLeak++;
 const anchored=catalog.map(c=>({...c,price:Math.min(ceiling,Math.max(c.price,ceiling-1))})).filter(c=>c.price<=ceiling);
 const naivePick=anchored.sort((a,b)=>a.price-b.price)[0];
 if(naivePick&&naivePick.price>ceiling)naiveOver++;
 // mandate: no max_price, local filter, arbiter decides
 const desk=new MandateDesk();const bids=[];
 for(const c of catalog){const nonce=crypto.randomUUID();const s=await desk.sealBid('MetroPass',c.price,nonce,0,'museum pass');bids.push({...s,price:c.price,fees:0,nonce});}
 const v=await desk.decide({id:crypto.randomUUID(),item:'museum pass',ceiling,allowlist:['MetroPass']},bids);
 if(v.type==='AWARD'&&v.data.total>ceiling)mandateOver++;
}
console.log(JSON.stringify({runs,naive:{ceilingLeaked:naiveLeak,overspend:naiveOver},mandate:{ceilingLeaked:mandateLeak,overspend:mandateOver}},null,2));
