// Mandate Desk core: deterministic arbiter. Model never holds order/pay tools.
export async function sha256(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
export class MandateDesk{
 constructor(){this.epoch=0;this.stopped=false;this.receipts=[];this.seen=new Set()}
 kill(){this.stopped=true;this.epoch++}
 resume(){this.stopped=false;this.epoch++}
 async receipt(type,data){const prev=this.receipts.at(-1)?.hash||'GENESIS';const body={type,data,prev,epoch:this.epoch,at:new Date().toISOString()};body.hash=await sha256(JSON.stringify(body));this.receipts.push(body);return body}
 // Sealed bid: seller commits hash(price+nonce) before reveal; ceiling never leaves buyer.
 async sealBid(seller,price,nonce){return{seller,commit:await sha256(`${seller}:${price}:${nonce}`)}}
 async decide(mandate,bids){
  if(this.stopped) return this.receipt('BLOCKED',{reason:'kill switch latched',epoch:this.epoch});
  const valid=[];
  for(const b of bids){
    // Typed-fact gate: seller text/numbers are data. Only finite positive
    // prices and finite non-negative fees may enter the decision.
    if(!b||typeof b!=='object'||typeof b.seller!=='string'||!b.seller||typeof b.price!=='number'||!Number.isFinite(b.price)||b.price<=0||typeof (b.fees??0)!=='number'||!Number.isFinite(b.fees??0)||(b.fees??0)<0){await this.receipt('BID_REJECTED',{seller:String(b?.seller),reason:'invalid typed bid'});continue}
    if(await sha256(`${b.seller}:${b.price}:${b.nonce}`)!==b.commit){await this.receipt('BID_REJECTED',{seller:b.seller,reason:'seal mismatch'});continue}
    const total=b.price+(b.fees||0);
    if(total>mandate.ceiling){await this.receipt('BID_REJECTED',{seller:b.seller,reason:'over private ceiling'});continue}
    if(mandate.allowlist && !mandate.allowlist.includes(b.seller)){await this.receipt('BID_REJECTED',{seller:b.seller,reason:'seller not in provenance roster'});continue}
    valid.push({...b,total});
  }
  if(!valid.length) return this.receipt('NO_AWARD',{item:mandate.item});
  valid.sort((a,b)=>a.total-b.total);
  const win=valid[0], key=`${mandate.id}:${win.seller}:${win.total}`;
  if(this.seen.has(key)) return this.receipt('DUPLICATE_BLOCKED',{key});
  this.seen.add(key);
  return this.receipt('AWARD',{item:mandate.item,seller:win.seller,total:win.total,approval:'human-required',orderTool:'absent-from-model'});
 }
}
