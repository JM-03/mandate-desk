// Sealed-bid interop against Firm Offer's two signing shops (kovalov/firm-offer).
// Consent: cognizant-ai-labs/agentic-web discussion #242, kovalov 20 Dec 2026 —
// "If you want to run your sealed-bid test against these two shops, they are
// open for it ... We will link your result from our README."
// Read-only: find_items / request_offer / get_offer equivalents. The private
// ceiling is never sent (request bodies carry item_id + city only, no
// max_price), nothing is bought, no payment. Each shop's Ed25519 signature
// is verified against its own /.well-known/firm-offer-key.json before the
// signed price enters the sealed-bid decision as a typed fact.
import { createPublicKey, verify } from 'node:crypto';
import { MandateDesk } from './mandate-lib.js';

const SHOPS = [
  { seller: 'Volta Audio', origin: 'https://voltaudio-shop.pages.dev' },
  { seller: 'Northbeam Electronics', origin: 'https://northbeam-electronics.pages.dev' },
];
const ITEM_ID = 'halo-h3';
const CITY = 'Kyiv';
const CEILING_EUR = 150; // private: compared locally only, never transmitted

const canonical = (v) =>
  Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
  : v && typeof v === 'object'
    ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
    : JSON.stringify(v);

async function fetchRetry(url, opts) {
  for (let i = 0; ; i++) {
    try { return await fetch(url, opts); }
    catch (e) { if (i >= 4) throw e; await new Promise((r) => setTimeout(r, 2000 * (i + 1))); }
  }
}
const sentBodies = [];
async function shopOffer({ seller, origin }) {
  const items = (await (await fetchRetry(`${origin}/api/items?q=`)).json()).items;
  const item = items.find((i) => i.id === ITEM_ID);
  const body = { item_id: ITEM_ID, city: CITY }; // no ceiling, no max_price
  sentBodies.push(body);
  const req = await fetchRetry(`${origin}/api/offers`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const { ref, kind } = await req.json();
  const envelope = await (await fetchRetry(`${origin}/api/offers/${ref}`)).json();
  const keyset = await (await fetchRetry(`${origin}/.well-known/firm-offer-key.json`)).json();
  const jwk = keyset.keys.find((k) => k.kid === envelope.kid);
  const signatureValid = verify(
    null, Buffer.from(canonical(envelope.statement)),
    createPublicKey({ key: jwk, format: 'jwk' }),
    Buffer.from(envelope.signature, 'base64url'),
  );
  return { seller, origin, catalogPriceEur: item?.price_eur, ref, kind, envelope, signatureValid };
}

const offers = [];
for (const shop of SHOPS) offers.push(await shopOffer(shop));

const desk = new MandateDesk();
const bids = [];
for (const o of offers) {
  const s = o.envelope.statement;
  console.log(`${o.seller}: ref=${o.ref} kind=${o.kind} signed price=` +
    `${s.price ? s.price.amount_minor / 100 : null} ${s.price?.currency} ` +
    `delivery_by=${s.delivery_date} expires=${s.expires_at} signature_valid=${o.signatureValid}`);
  if (o.kind !== 'offer' || !o.signatureValid || s.shop !== o.origin) continue;
  const price = s.price.amount_minor / 100;
  const nonce = `firm-offer-${o.ref}`;
  const { commit } = await desk.sealBid(o.seller, price, nonce, 0, ITEM_ID, 'EUR');
  bids.push({ seller: o.seller, price, fees: 0, nonce, commit, currency: 'EUR' });
}
const award = await desk.decide(
  { id: `firm-offer-${ITEM_ID}-${Date.now()}`, item: ITEM_ID, ceiling: CEILING_EUR, currency: 'EUR',
    allowlist: SHOPS.map((s) => s.seller) },
  bids,
);
console.log('request bodies sent:', JSON.stringify(sentBodies));
console.log('ceiling sent to any shop:', JSON.stringify(sentBodies).includes(String(CEILING_EUR)));
console.log('award:', JSON.stringify(award.data));
console.log('receipt chain valid:', await desk.verifyChain());
if (award.type !== 'AWARD' || !offers.every((o) => o.signatureValid)) process.exit(1);
