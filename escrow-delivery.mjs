// End-to-end digital-good escrow: award -> fund -> deliver the actual
// trap-pack report -> release only when the delivered bytes hash-match.
// Run: node escrow-delivery.mjs
import {EscrowDesk, sha256} from './mandate-lib.js';
import {readFileSync} from 'node:fs';
const desk = new EscrowDesk();
const mandate = {id:'escrow-delivery-1', item:'trap-pack-report', ceiling:20, allowlist:['mandate-store']};
const sealed = await desk.sealBid('mandate-store', 14, 'n-store-14', 0, 'trap-pack-report');
const award = await desk.decide(mandate, [{...sealed, price:14, fees:0, nonce:'n-store-14'}]);
console.log('AWARD', award.data.seller, '$'+award.data.total);
const funded = await desk.fund(award, 14);
console.log('FUNDED', funded.data.id, 'release:', funded.data.release);
const report = readFileSync('EVIDENCE.md','utf8');
const delivered = await desk.deliver(funded.data.id, report);
console.log('DELIVERED proofHash', delivered.data.proofHash.slice(0,16)+'…', 'bytes', report.length);
const wrong = await desk.release(funded.data.id, await sha256('not the report'));
console.log('RELEASE wrong proof:', wrong.type);
const released = await desk.release(funded.data.id, await sha256(report));
console.log('RELEASE matching proof:', released.type, '$'+released.data.amount);
console.log('chain valid:', await desk.verifyChain(), 'receipts:', desk.receipts.length);
if (released.type!=='ESCROW_RELEASED' || !(await desk.verifyChain())) process.exit(1);
