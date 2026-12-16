import {sellerScore,refundEligible} from './escrow.mjs';
const rs=[{type:'ESCROW_RELEASED',data:{seller:'s'}},{type:'ESCROW_RELEASED',data:{seller:'s'}},{type:'ESCROW_REFUNDED',data:{seller:'s'}},{type:'BID_REJECTED',data:{seller:'s'}}];
const sc=sellerScore(rs,'s'); console.assert(sc.score===0.67&&sc.rejected===1,'score from receipts');
console.assert(refundEligible({state:'FUNDED',deadlineMs:100},101),'deadline passed refundable');
console.assert(!refundEligible({state:'DELIVERED',deadlineMs:100},101),'delivered not auto-refund');
console.log('upgrade-test PASS',JSON.stringify(sc));
