// Adopter-path test: everything below imports ONLY the drop-in library,
// exactly what another site gets from mandate-lib.js. No core/escrow imports.
import {EscrowDesk, poolShares, x402Requirements, sellerScore, collusionRadar, mandateCredit, sha256} from './mandate-lib.js';
const desk=new EscrowDesk();
const item='San Francisco museum pass';
const seal=async(seller,price,nonce)=>({seller,price,fees:0,nonce,commit:(await desk.sealBid(seller,price,nonce,0,item)).commit});
const bids=[await seal('MetroPass',35,'n1'),await seal('CityGlide',108,'n2')];
const award=await desk.decide({id:'lib-1',item,ceiling:80,allowlist:['MetroPass','CityGlide']},bids);
console.assert(award.type==='AWARD'&&award.data.seller==='MetroPass'&&award.data.total===35,'award');
const funded=await desk.fund(award,35);
console.assert(funded.type==='ESCROW_FUNDED','fund');
const early=await desk.release(funded.data.id,'whatever');
console.assert(early.type==='RELEASE_REJECTED','no release before delivery');
const proof='ticket:EXP-SF-02:guest';
await desk.deliver(funded.data.id,proof);
const released=await desk.release(funded.data.id,await sha256(proof));
console.assert(released.type==='ESCROW_RELEASED','release on proof');
console.assert(await desk.verifyChain(),'receipt chain');
const shares=poolShares([{id:'a',ceiling:50},{id:'b',ceiling:30}],64);
console.assert(shares[0].share===40&&shares[1].share===24,'private-ceiling pooling');
console.assert(x402Requirements({amountUsd:35,payTo:'0xabc'}).amount==='35000000','x402 amount');
console.assert(sellerScore(desk.receipts,'MetroPass').score===1,'seller score from receipts');
console.assert(collusionRadar(desk.receipts).flag===false,'collusion radar quiet on honest history');
console.assert(mandateCredit(desk.receipts,'nobody').autoApprovalLimit===0,'mandate credit floor');
console.log('PASS lib-only flow: award>escrow>deliver>release, pooling, x402, score, radar, credit; receipts',desk.receipts.length);
