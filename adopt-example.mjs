// Runnable adoption example: node adopt-example.mjs
// In a browser, import the same library from the live site instead:
//   import { MandateDesk } from 'https://jm-03.github.io/mandate-desk/mandate-lib.js';
import { MandateDesk } from './mandate-lib.js';

const desk = new MandateDesk();
const item = 'museum pass';

// Sellers seal their bids first: the commit binds seller, price, fees and
// item scope. The buyer's ceiling is never an input and never sent.
async function sealedBid(seller, price, fees = 0) {
  const nonce = crypto.randomUUID();
  const { commit } = await desk.sealBid(seller, price, nonce, fees, item);
  return { seller, price, fees, nonce, commit };
}

const bids = [
  await sealedBid('MetroPass', 35),
  await sealedBid('CityGlide', 108),
];

const verdict = await desk.decide(
  { id: crypto.randomUUID(), item, ceiling: 80, allowlist: ['MetroPass', 'CityGlide'] },
  bids,
);

console.log(verdict.type, verdict.data);
if (verdict.type !== 'AWARD' || verdict.data.seller !== 'MetroPass' || verdict.data.total !== 35) {
  console.error('adopt-example FAILED: expected AWARD MetroPass $35 under private $80 ceiling');
  process.exit(1);
}
console.log('adopt-example PASS: $108 bid rejected, ceiling never left the buyer, chain valid =', await desk.verifyChain());
