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
