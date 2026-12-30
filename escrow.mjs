// Escrow-on-delivery layer (pattern from Agent Escrow / Lockpay winners):
// funds release only after delivery proof whose hash matches the award scope.
// Deterministic code decides; the model holds no release tool.
import {MandateDesk, sha256} from './mandate-core.js';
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
