// Escrow-on-delivery layer (pattern from Agent Escrow / Lockpay winners):
// funds release only after delivery proof whose hash matches the award scope.
// Deterministic code decides; the model holds no release tool.
import {MandateDesk, sha256} from './mandate-core.js';
export class EscrowDesk extends MandateDesk{
 constructor(){super();this.escrows=new Map()}
 async fund(award, amount){
  if(this.stopped) return this.receipt('ESCROW_BLOCKED',{reason:'kill switch latched'});
  if(!award||award.type!=='AWARD'||!isFinite(amount)||amount<=0||amount!==award.data.total)
    return this.receipt('ESCROW_REJECTED',{reason:'amount must equal award total'});
  const id=award.hash.slice(0,16);
  if(this.escrows.has(id)) return this.receipt('ESCROW_DUPLICATE',{id});
  this.escrows.set(id,{id,seller:award.data.seller,item:award.data.item,amount,state:'FUNDED'});
  return this.receipt('ESCROW_FUNDED',{id,seller:award.data.seller,amount,release:'on-delivery-proof'});
 }
 async deliver(id, proof){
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
  return this.receipt('ESCROW_RELEASED',{id,seller:e.seller,amount:e.amount,proofHash:e.proofHash});
 }
 async refund(id){
  const e=this.escrows.get(id);
  if(!e||e.state==='RELEASED'||e.state==='REFUNDED')
    return this.receipt('REFUND_REJECTED',{id:String(id),reason:'rejected'});
  e.state='REFUNDED';
  return this.receipt('ESCROW_REFUNDED',{id,amount:e.amount});
 }
}
// x402 payment requirements for the winning amount (exact scheme).
export function x402Requirements({amountUsd, payTo, network='eip155:84532', asset='0x036CbD53842c5426634e7929541eC2318f3dCF7e'}){
 return {scheme:'exact',network,asset,payTo,amount:String(Math.round(amountUsd*1e6)),maxTimeoutSeconds:120};
}
