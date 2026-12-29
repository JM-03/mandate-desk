// Mandate Desk core: deterministic arbiter. Model never holds order/pay tools.
export async function sha256(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
const isCentAmount=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x*100-Math.round(x*100))<1e-9;
export class MandateDesk{
 constructor(){this.epoch=0;this.stopped=false;this.receipts=[];this.seen=new Set();this._rq=Promise.resolve()}
 kill(){this.stopped=true;this.epoch++}
 resume(){this.stopped=false;this.epoch++}
 // Receipt writes are queued on one promise: two concurrent calls must
 // not both read the same prev and fork the chain (GS-26).
 receipt(type,data){const run=async()=>{const prev=this.receipts.at(-1)?.hash||'GENESIS';const body={type,data,prev,epoch:this.epoch,at:new Date().toISOString()};body.hash=await sha256(JSON.stringify(body));this.receipts.push(body);return body};const p=this._rq.then(run,run);this._rq=p.catch(()=>{});return p}
 // Recompute every receipt hash and prev-link; any edited receipt breaks the chain.
 async verifyChain(){let prev='GENESIS';for(const r of this.receipts){if(r.prev!==prev)return false;const body={type:r.type,data:r.data,prev:r.prev,epoch:r.epoch,at:r.at};if(await sha256(JSON.stringify(body))!==r.hash)return false;prev=r.hash}return true}
 // Sealed bid: commit binds seller, price, fees and item scope before reveal;
 // changing fees or replaying the bid for another item breaks the seal.
 // The private ceiling is never an input to the seal and never leaves the buyer.
 async sealBid(seller,price,nonce,fees=0,scope='',currency='USD'){return{seller,commit:await sha256(JSON.stringify([seller,price,fees,scope,nonce,currency]))}}
 async decide(mandate,bids){
  if(this.stopped) return this.receipt('BLOCKED',{reason:'kill switch latched',epoch:this.epoch});
  // Snapshot mandate fields exactly once: a getter that mutates ceiling
  // between the gate check and the comparison must not raise the ceiling.
  const mId=mandate?.id,mItem=mandate?.item,mCeiling=mandate?.ceiling,mAllow=mandate?.allowlist,mCur=mandate?.currency;
  // Mandate gate: a NaN/Infinity/missing ceiling must never award, and the
  // roster must be a non-empty array of seller names — a missing roster
  // used to award to anyone, a string roster matched by substring.
  if(typeof mId!=='string'||!mId||typeof mItem!=='string'||!mItem||typeof mCeiling!=='number'||!Number.isFinite(mCeiling)||mCeiling<=0||!Array.isArray(bids)||!Array.isArray(mAllow)||!mAllow.length||!mAllow.every(x=>typeof x==='string'&&x))
    return this.receipt('NO_AWARD',{reason:'invalid mandate'});
  mandate={id:mId,item:mItem,ceiling:mCeiling,allowlist:[...mAllow],currency:typeof mCur==='string'&&mCur?mCur:'USD'};
  // Exactly-once per mandate, checked before any bid is evaluated so a
  // second run cannot be used to probe the ceiling either.
  if(this.seen.has(mandate.id)) return this.receipt('DUPLICATE_BLOCKED',{mandate:mandate.id});
  this.seen.add(mandate.id); // claim synchronously: concurrent decide() cannot double-award (GS-13)
  const epochAtStart=this.epoch;
  const valid=[]; const sellersSeen=new Set();
  for(const b of bids){
    // Typed-fact gate: seller text/numbers are data. Only cent-precise
    // positive prices and cent-precise non-negative fees may enter.
    // Every rejection carries the same generic reason: distinct reasons
    // (over-ceiling vs not-in-roster) would be a ceiling-probing oracle.
    // Snapshot bid fields exactly once for the same getter reason.
    const seller=b?.seller,price=b?.price,fees=b?.fees??0,nonce=b?.nonce,commit=b?.commit,currency=b?.currency;
    if(!b||typeof b!=='object'||typeof seller!=='string'||!seller||seller!==seller.trim()||!isCentAmount(price)||price<0.01||!isCentAmount(fees)||fees<0||typeof nonce!=='string'||!nonce||typeof commit!=='string'){await this.receipt('BID_REJECTED',{seller:typeof seller==='string'?seller:'invalid',reason:'rejected'});continue}
    if((currency??'USD')!==(mandate.currency||'USD')){await // GS-06: no-currency bid is USD only this.receipt('BID_REJECTED',{seller,reason:'rejected'});continue}
    if(await sha256(JSON.stringify([seller,price,fees,mandate.item,nonce,currency??'USD']))!==commit){await this.receipt('BID_REJECTED',{seller,reason:'rejected'});continue}
    if(!mandate.allowlist.includes(seller)){await this.receipt('BID_REJECTED',{seller,reason:'rejected'});continue}
    // One bid per seller per round (GS-04), but the slot is claimed only
    // by a sealed, roster bid: a junk bid in another seller's name must
    // not consume that seller's slot and block the real bid (GS-24).
    if(sellersSeen.has(seller)){await this.receipt('BID_REJECTED',{seller,reason:'rejected'});continue} sellersSeen.add(seller);
    const total=Math.round((price+fees)*100)/100;
    if(total>mandate.ceiling){await this.receipt('BID_REJECTED',{seller,reason:'rejected'});continue}
    valid.push({seller,price,fees,nonce,commit,total});
  }
  if(this.stopped||this.epoch!==epochAtStart) return this.receipt('BLOCKED',{reason:'kill switch latched during decision',epoch:this.epoch});
  if(!valid.length) return this.receipt('NO_AWARD',{item:mandate.item,mandate:mandate.id});
  valid.sort((a,b)=>a.total-b.total);
  const win=valid[0];
  return this.receipt('AWARD',{mandate:mandate.id,commit:win.commit,item:mandate.item,seller:win.seller,total:win.total,currency:mandate.currency||'USD',approval:'human-required',orderTool:'absent-from-model'});
 }
}
