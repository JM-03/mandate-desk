// Mandate Desk core: deterministic arbiter. Model never holds order/pay tools.
export async function sha256(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
const isCentAmount=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x*100-Math.round(x*100))<1e-9;
export class MandateDesk{
 constructor(){this.epoch=0;this.stopped=false;this.receipts=[];this.seen=new Set()}
 kill(){this.stopped=true;this.epoch++}
 resume(){this.stopped=false;this.epoch++}
 async receipt(type,data){const prev=this.receipts.at(-1)?.hash||'GENESIS';const body={type,data,prev,epoch:this.epoch,at:new Date().toISOString()};body.hash=await sha256(JSON.stringify(body));this.receipts.push(body);return body}
 // Recompute every receipt hash and prev-link; any edited receipt breaks the chain.
 async verifyChain(){let prev='GENESIS';for(const r of this.receipts){if(r.prev!==prev)return false;const body={type:r.type,data:r.data,prev:r.prev,epoch:r.epoch,at:r.at};if(await sha256(JSON.stringify(body))!==r.hash)return false;prev=r.hash}return true}
 // Sealed bid: commit binds seller, price, fees and item scope before reveal;
 // changing fees or replaying the bid for another item breaks the seal.
 // The private ceiling is never an input to the seal and never leaves the buyer.
 async sealBid(seller,price,nonce,fees=0,scope=''){return{seller,commit:await sha256(JSON.stringify([seller,price,fees,scope,nonce]))}}
 async decide(mandate,bids){
  if(this.stopped) return this.receipt('BLOCKED',{reason:'kill switch latched',epoch:this.epoch});
  // Mandate gate: a NaN/Infinity/missing ceiling must never award.
  if(!mandate||typeof mandate.id!=='string'||!mandate.id||typeof mandate.item!=='string'||!mandate.item||typeof mandate.ceiling!=='number'||!Number.isFinite(mandate.ceiling)||mandate.ceiling<=0||!Array.isArray(bids))
    return this.receipt('NO_AWARD',{reason:'invalid mandate'});
  // Exactly-once per mandate, checked before any bid is evaluated so a
  // second run cannot be used to probe the ceiling either.
  if(this.seen.has(mandate.id)) return this.receipt('DUPLICATE_BLOCKED',{mandate:mandate.id});
  const valid=[];
  for(const b of bids){
    // Typed-fact gate: seller text/numbers are data. Only cent-precise
    // positive prices and cent-precise non-negative fees may enter.
    // Every rejection carries the same generic reason: distinct reasons
    // (over-ceiling vs not-in-roster) would be a ceiling-probing oracle.
    const fees=b?.fees??0;
    if(!b||typeof b!=='object'||typeof b.seller!=='string'||!b.seller||b.seller!==b.seller.trim()||!isCentAmount(b.price)||b.price<0.01||!isCentAmount(fees)||fees<0||typeof b.nonce!=='string'||!b.nonce||typeof b.commit!=='string'){await this.receipt('BID_REJECTED',{seller:String(b?.seller),reason:'rejected'});continue}
    if(await sha256(JSON.stringify([b.seller,b.price,fees,mandate.item,b.nonce]))!==b.commit){await this.receipt('BID_REJECTED',{seller:b.seller,reason:'rejected'});continue}
    const total=Math.round((b.price+fees)*100)/100;
    if(total>mandate.ceiling){await this.receipt('BID_REJECTED',{seller:b.seller,reason:'rejected'});continue}
    if(mandate.allowlist && !mandate.allowlist.includes(b.seller)){await this.receipt('BID_REJECTED',{seller:b.seller,reason:'rejected'});continue}
    valid.push({...b,total});
  }
  if(!valid.length) return this.receipt('NO_AWARD',{item:mandate.item});
  valid.sort((a,b)=>a.total-b.total);
  const win=valid[0];
  this.seen.add(mandate.id);
  return this.receipt('AWARD',{item:mandate.item,seller:win.seller,total:win.total,approval:'human-required',orderTool:'absent-from-model'});
 }
}
