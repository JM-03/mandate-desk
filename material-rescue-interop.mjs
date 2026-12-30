// Sealed-bid interop against Material Rescue's three seller services
// (chanhduc321-cmd/material-rescue). Consent: issue #1, owner 28 Dec 2026
// 21:10 WIB — "I'm in for option 1!" Option 1 = one sealed-bid mandate
// asking the three seller sites for a quote, private ceiling never sent,
// nothing reserved, bought or paid, labelled a reciprocal peer run (the
// sellers are the owner's own simulated demo services), not adoption.
// The owner asked bridge vs direct quote APIs: this run calls the quote
// APIs directly (POST /api/actions/quote), the same endpoint the seller
// action bridge wraps. The quote schema is closed
// (additionalProperties: false) with no price/ceiling field; the RFQ sent
// carries only the 6 allowlisted fields. Buyer rules (deadline, exact
// quantity vs MOQ, grade/standard/zone, valid COA) are checked in code
// before a quote may enter the sealed-bid decision as a typed fact.
import { MandateDesk } from './mandate-lib.js';

const SELLERS = [
  { seller: 'Material Rescue Seller A', origin: 'https://proactive-grace-production-c43ce65e.up.railway.app' },
  { seller: 'Material Rescue Seller B', origin: 'https://loving-transformation-production-b939f100.up.railway.app' },
  { seller: 'Material Rescue Seller C', origin: 'https://pretty-embrace-production-73b66dba.up.railway.app' },
];
const QTY_KG = 20;
const DEADLINE = '2026-12-29T11:00:00+07:00';
const CEILING_VND = 1_150_000; // private: compared locally only, never transmitted
const RFQ = {
  rfq_id: 'mandate-desk-interop-2026-12-28',
  material_code: 'NVL-FLOUR-A1',
  qty_kg: QTY_KG,
  delivery_deadline: DEADLINE,
  delivery_zone: 'HCMC-D7',
  required_qc: { grade: 'A1', standard: 'ISO-22000', coa_required: true },
}; // no ceiling, no max_price, no budget field exists in the schema

async function quote({ seller, origin }) {
  const res = await fetch(`${origin}/api/actions/quote?session=mandate-desk-interop-28dec`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://jm-03.github.io' },
    body: JSON.stringify(RFQ),
  });
  const body = await res.json();
  return { seller, origin, status: res.status, quote: body };
}

function ruleCheck(q) {
  const reasons = [];
  if (q.material_code !== RFQ.material_code) reasons.push('material mismatch');
  if (q.grade !== 'A1' || q.standard !== 'ISO-22000') reasons.push('grade/standard mismatch');
  if (q.zone !== RFQ.delivery_zone) reasons.push('zone mismatch');
  if (q.coa?.status !== 'VALID') reasons.push(`COA ${q.coa?.status}`);
  if (Date.parse(q.eta) > Date.parse(DEADLINE)) reasons.push(`ETA ${q.eta} after deadline ${DEADLINE}`);
  if (q.moq_kg > QTY_KG) reasons.push(`MOQ ${q.moq_kg} kg exceeds exact need ${QTY_KG} kg (surplus not allowed)`);
  if (q.available_kg < QTY_KG) reasons.push(`only ${q.available_kg} kg available`);
  return reasons;
}

const results = [];
for (const s of SELLERS) results.push(await quote(s));

const desk = new MandateDesk();
const bids = [];
for (const r of results) {
  const q = r.quote;
  const total = q.unit_price_vnd * QTY_KG;
  const reasons = r.status === 200 ? ruleCheck(q) : [`HTTP ${r.status}`];
  console.log(`${r.seller}: quote=${q.quote_id} ${q.unit_price_vnd} VND/kg MOQ=${q.moq_kg}kg ` +
    `ETA=${q.eta} COA=${q.coa?.status} total20kg=${total} VND ` +
    (reasons.length ? `REJECTED (${reasons.join('; ')})` : 'eligible'));
  if (reasons.length) continue;
  const nonce = `material-rescue-${q.quote_id}`;
  const { commit } = await desk.sealBid(r.seller, total, nonce, 0, RFQ.material_code, 'VND');
  bids.push({ seller: r.seller, price: total, fees: 0, nonce, commit, currency: 'VND' });
}
const award = await desk.decide(
  { id: `material-rescue-${Date.now()}`, item: RFQ.material_code, ceiling: CEILING_VND, currency: 'VND',
    allowlist: SELLERS.map((s) => s.seller) },
  bids,
);
console.log('RFQ sent to each seller:', JSON.stringify(RFQ));
console.log('ceiling sent to any seller:', JSON.stringify(RFQ).includes(String(CEILING_VND)));
console.log('award:', JSON.stringify(award.data));
console.log('receipt chain valid:', await desk.verifyChain());
console.log('nothing reserved, held, bought or paid: quote endpoint only');
if (award.type !== 'AWARD') process.exit(1);
