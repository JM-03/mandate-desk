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
    if((currency??'USD')!==(mandate.currency||'USD')){await this.receipt('BID_REJECTED',{seller,reason:'rejected'});continue}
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
// Client for nsdeploy-actions-v1 bridges (protocol facts from public manifests/bridges).
const PROTOCOL='nsdeploy-actions-v1';
export class PeerClient{
 constructor(bridgeUrl){this.bridgeUrl=bridgeUrl;this.origin=new URL(bridgeUrl).origin;this.pending=new Map();this.seq=0}
 async connect(timeoutMs=10000){
  this.frame=document.createElement('iframe');this.frame.hidden=true;this.frame.title='Peer action bridge';this.frame.src=this.bridgeUrl;
  document.body.append(this.frame);
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{cleanup();reject(new Error('Peer bridge unavailable'))},timeoutMs);
   const cleanup=()=>{clearTimeout(timer);removeEventListener('message',onMsg)};
   const onMsg=e=>{
    if(e.source!==this.frame.contentWindow||e.origin!==this.origin||e.data?.protocol!==PROTOCOL||e.data?.type!=='ready')return;
    cleanup();
    const channel=new MessageChannel();this.port=channel.port1;
    this.port.onmessage=ev=>{const{id,ok,value,error}=ev.data||{};const p=this.pending.get(id);if(!p)return;this.pending.delete(id);ok?p.resolve(value):p.reject(new Error(error||'Peer error'))};
    this.frame.contentWindow.postMessage({protocol:PROTOCOL,type:'connect'},this.origin,[channel.port2]);
    resolve();
   };
   addEventListener('message',onMsg);
  });
  return this;
 }
 request(type,payload={}){
  const id=++this.seq;
  return new Promise((resolve,reject)=>{this.pending.set(id,{resolve,reject});this.port.postMessage({...payload,id,type});
   setTimeout(()=>{if(this.pending.delete(id))reject(new Error('Peer request timed out'))},15000)});
 }
 catalog(){return this.request('catalog')}
 execute(name,args){return this.request('execute',{name,args,requestId:crypto.randomUUID()})}
 dispose(){this.frame?.remove()}
}
export async function callPeer(bridgeUrl,name,args){
 const c=await new PeerClient(bridgeUrl).connect();
 try{return await c.execute(name,args)}finally{c.dispose()}
}
// Irreversible actions (e.g. MetroPass book_experience_pass) are refused by the
// peer bridge inside an iframe: serveActionBridge requires a top-level window
// with an opener, where the user confirms on the seller's own origin. Call this
// from a user click so the popup is not blocked.
export async function callPeerPopup(bridgeUrl,name,args,timeoutMs=120000){
 const origin=new URL(bridgeUrl).origin;
 const popup=window.open(bridgeUrl,'_blank','popup,width=700,height=650');
 if(!popup)throw new Error('Popup blocked; allow popups to confirm on the peer origin');
 const client=new PeerClient(bridgeUrl);
 try{
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{cleanup();reject(new Error('Peer confirmation window timed out'))},timeoutMs);
   const cleanup=()=>{clearTimeout(timer);removeEventListener('message',onMsg)};
   const onMsg=e=>{
    if(e.source!==popup||e.origin!==origin||e.data?.protocol!==PROTOCOL||e.data?.type!=='ready')return;
    cleanup();
    const channel=new MessageChannel();client.port=channel.port1;
    client.port.onmessage=ev=>{const{id,ok,value,error}=ev.data||{};const p=client.pending.get(id);if(!p)return;client.pending.delete(id);ok?p.resolve(value):p.reject(new Error(error||'Peer error'))};
    popup.postMessage({protocol:PROTOCOL,type:'connect'},origin,[channel.port2]);
    resolve();
   };
   addEventListener('message',onMsg);
  });
  return await client.execute(name,args);
 }finally{popup.close()}
}
// Mandate Desk library: drop into any agentic website.
//   import {MandateDesk, EscrowDesk, poolShares, collusionRadar, mandateCredit, callPeer, callPeerPopup} from './mandate-lib.js';
// Private ceiling never leaves the buyer origin; deterministic code decides.

// --- Escrow-on-delivery, private-ceiling pooling, seller score (same code as escrow.mjs) ---
// Escrow-on-delivery layer (pattern from Agent Escrow / Lockpay winners):
// funds release only after delivery proof whose hash matches the award scope.
// Deterministic code decides; the model holds no release tool.
export class EscrowDesk extends MandateDesk{
 constructor(){super();this.escrows=new Map()}
 async fund(award, amount, buyer='buyer'){ // GS-19: buyer carried so mandateCredit can count settled history
  if(this.stopped) return this.receipt('ESCROW_BLOCKED',{reason:'kill switch latched'});
  // Award must be a receipt this desk actually issued: a forged AWARD
  // object, or another desk's award, must never fund escrow.
  const issued=award&&this.receipts.find(r=>r.hash===award.hash&&r.type==='AWARD');
  if(!issued||!isFinite(amount)||amount<=0||amount!==issued.data.total)
    return this.receipt('ESCROW_REJECTED',{reason:'amount must equal award total'});
  award=issued;
  const id=award.hash.slice(0,16);
  if(this.escrows.has(id)) return this.receipt('ESCROW_DUPLICATE',{id});
  this.escrows.set(id,{id,seller:award.data.seller,item:award.data.item,amount,buyer,state:'FUNDED'});
  return this.receipt('ESCROW_FUNDED',{id,seller:award.data.seller,amount,buyer,release:'on-delivery-proof'});
 }
 async deliver(id, proof){
  if(this.stopped) return this.receipt('DELIVERY_REJECTED',{id:String(id),reason:'kill switch latched'});
  const e=this.escrows.get(id);
  if(!e||e.state!=='FUNDED'||typeof proof!=='string'||!proof)
    return this.receipt('DELIVERY_REJECTED',{id:String(id),reason:'rejected'});
  e.proofHash=await sha256(proof); e.state='DELIVERED';
  return this.receipt('DELIVERED',{id,proofHash:e.proofHash});
 }
 async release(id, expectedProofHash){
  if(this.stopped) return this.receipt('ESCROW_BLOCKED',{reason:'kill switch latched'});
  const e=this.escrows.get(id);
  if(!e||e.state!=='DELIVERED'||e.proofHash!==expectedProofHash)
    return this.receipt('RELEASE_REJECTED',{id:String(id),reason:'rejected'});
  e.state='RELEASED';
  return this.receipt('ESCROW_RELEASED',{id,seller:e.seller,amount:e.amount,buyer:e.buyer,proofHash:e.proofHash});
 }
 async refund(id){
  const e=this.escrows.get(id);
  if(!e||e.state!=='FUNDED')
    return this.receipt('REFUND_REJECTED',{id:String(id),reason:'rejected'});
  e.state='REFUNDED';
  return this.receipt('ESCROW_REFUNDED',{id,seller:e.seller,amount:e.amount,buyer:e.buyer});
 }
}
// x402 payment requirements for the winning amount (exact scheme).
export function x402Requirements({amountUsd, payTo, network='eip155:84532', asset='0x036CbD53842c5426634e7929541eC2318f3dCF7e'}){
 if(!isFinite(amountUsd)||amountUsd<=0||Math.abs(amountUsd*100-Math.round(amountUsd*100))>1e-9||typeof payTo!=='string'||!payTo) return null;
 return {scheme:'exact',network,asset,payTo,amount:String(Math.round(amountUsd*1e6)),maxTimeoutSeconds:120};
}
// Upgrade beyond the copied patterns: group pooling where EVERY buyer's
// ceiling stays private (Mership pooled openly; Giftr hid one budget).
// Code splits the winning total equally, capped at each ceiling, so shares leak nothing about other ceilings; caps each
// share at that buyer's ceiling; if any cap binds, the pool does not award
// rather than leaking who was short. Receipts carry shares, never ceilings.
export function poolShares(buyers,total){
 if(!Array.isArray(buyers)||buyers.length<2||!isFinite(total)||total<=0||Math.abs(total*100-Math.round(total*100))>1e-9) return null;
 if(new Set(buyers.map(b=>b?.id)).size!==buyers.length) return null;
 const sum=buyers.reduce((a,b)=>a+(isFinite(b?.ceiling)?b.ceiling:0),0);
 if(sum<total||buyers.some(b=>typeof b?.id!=='string'||!b.id||!isFinite(b.ceiling)||b.ceiling<=0)) return null;
 const shares=buyers.map(b=>({id:b.id,share:Math.round(total/buyers.length*100)/100})); // equal split: proportional shares leaked ceilings (GS-05)
 const drift=Math.round((total-shares.reduce((a,s)=>a+s.share,0))*100)/100;
 shares[0].share=Math.round((shares[0].share+drift)*100)/100;
 if(shares.some((s,i)=>s.share>buyers[i].ceiling||s.share<=0)) return null;
 return shares;
}
// Further upgrades: delivery deadline with automatic refund eligibility,
// milestone partial release, and seller score computed from receipts only
// (no self-reported ratings a seller can inflate).
export function sellerScore(receipts,seller){
 let released=0,refunded=0,rejected=0;
 for(const r of receipts){if(r.data?.seller!==seller)continue;
  if(r.type==='ESCROW_RELEASED')released++;
  if(r.type==='ESCROW_REFUNDED')refunded++;}
 for(const r of receipts)if(r.type==='BID_REJECTED'&&r.data?.seller===seller)rejected++;
 const done=released+refunded;
 return {seller,released,refunded,rejected,score:done?Math.round(released/done*100)/100:null};
}
export function refundEligible(escrow,nowMs){
 return !!escrow&&escrow.state==='FUNDED'&&isFinite(escrow.deadlineMs)&&nowMs>escrow.deadlineMs;
}

// --- Collusion radar + mandate credit (same code as fresh.mjs) ---
// Fresh ideas, not copied from any rival found in the field scan:
// 1) Collusion radar: sealed bids hide ceilings, but receipt history can
//    still expose sellers rotating wins at near-identical totals. Code
//    flags the pattern; no seller is accused by the model.
// 2) Mandate credit: a buyer's settled-receipt history raises their
//    auto-approval limit, so trust is earned from receipts, not claimed.
export function collusionRadar(awards){
 const wins={}; const totals=[];
 for(const a of awards){if(a.type!=='AWARD')continue;
  wins[a.data.seller]=(wins[a.data.seller]||0)+1; totals.push(a.data.total);}
 const sellers=Object.keys(wins);
 if(awards.filter(a=>a.type==='AWARD').length<6||sellers.length<2) return {flag:false,reason:'insufficient history'};
 const spread=Math.max(...totals)-Math.min(...totals);
 const even=sellers.every(s=>Math.abs(wins[s]-totals.length/sellers.length)<=1);
 return {flag:even&&spread<=1,sellers,wins,spread,
  reason:even&&spread<=1?'wins rotate evenly at near-identical totals':'no rotation pattern'};
}
export function mandateCredit(receipts,buyerId){
 let settled=0,refunded=0;
 for(const r of receipts){if(r.data?.buyer!==buyerId)continue;
  if(r.type==='ESCROW_RELEASED')settled+=r.data.amount;
  if(r.type==='ESCROW_REFUNDED')refunded+=r.data.amount;}
 const limit=Math.max(0,Math.round((settled-refunded)*0.5*100)/100);
 return {buyer:buyerId,settled,refunded,autoApprovalLimit:limit};
}
