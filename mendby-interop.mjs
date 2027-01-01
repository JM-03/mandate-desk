// Sealed-bid interop against Mendby's three sample contractors
// (works-on-my-box/mendby). Consent: issue #1 — owner 26 Dec 2026 said yes
// to asking the three sample contractors any time (samples, nothing booked
// with a real company); 30 Dec 2026 confirmed the sealed-bid round against
// the live version with the order field, quoting the result in their entry
// with a link; 31 Dec 2026 said the fixes are online two days early and
// the round can start whenever it suits us. This run: one mandate, each
// contractor asked in its own price-list code for the same city order,
// private ceiling never sent (request bodies carry only
// {trade, borough, correctBy, order} — no price/ceiling field exists),
// nothing booked, held or paid; offer endpoint only. The contractors are
// the owner's own sample sites, so this is a labelled reciprocal peer
// run, not adoption.
import { MandateDesk } from './mandate-lib.js';

const CONTRACTORS = [
  { seller: 'Sample Larkspur Repairs', id: 'larkspur', trade: 'plaster_paint', origin: 'https://sample-larkspur.pages.dev' },
  { seller: 'Sample Tamarack Repairs', id: 'tamarack', trade: 'walls_ceilings', origin: 'https://sample-tamarack.pages.dev' },
  { seller: 'Sample Thriftwell Repairs', id: 'thriftwell', trade: 'paint_and_patch', origin: 'https://sample-thriftwell.pages.dev' },
];
const BOROUGH = 'BROOKLYN';
const CORRECT_BY = '2027-01-20';
const ORDER = 'REPAIR THE BROKEN OR DEFECTIVE PLASTERED SURFACES AND PAINT AT CEILING';
const CEILING_USD = 400; // private, pre-committed in prep 26 Dec; compared locally only, never transmitted

const fromB64Url = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function verifySigned(signed, keys) {
  if (!signed?.statement || !signed?.sig) return null;
  let stmt;
  try { stmt = JSON.parse(signed.statement); } catch { return null; }
  for (const jwk of keys ?? []) {
    try {
      const key = await crypto.subtle.importKey('jwk', jwk, 'Ed25519', false, ['verify']);
      const ok = await crypto.subtle.verify('Ed25519', key,
        fromB64Url(signed.sig), new TextEncoder().encode(signed.statement));
      if (ok) return stmt;
    } catch { /* try next key */ }
  }
  return null;
}

// The same offer request on the same day returns the same offer, so a
// retry after a dropped socket cannot create a second, different bid.
async function fetchRetry(url, opts) {
  let last;
  for (let i = 0; i < 4; i++) {
    try { return await fetch(url, opts); } catch (e) { last = e; await new Promise((r) => setTimeout(r, 800)); }
  }
  throw last;
}

async function ask(c) {
  const wk = await (await fetchRetry(`${c.origin}/.well-known/accord-party.json`)).json();
  const body = { trade: c.trade, borough: BOROUGH, correctBy: CORRECT_BY, order: ORDER };
  const res = await fetchRetry(`${c.origin}/api/offer`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://jm-03.github.io' },
    body: JSON.stringify(body),
  });
  const resp = await res.json();
  const stmt = await verifySigned(resp.signed, wk.keys);
  return { ...c, wk, sent: body, status: res.status, resp, stmt };
}

function ruleCheck(r) {
  const reasons = [];
  if (r.status !== 200) reasons.push(`HTTP ${r.status}`);
  if (r.wk.sample !== true) reasons.push('not labelled sample');
  if (!r.stmt) { reasons.push('signed statement missing or Ed25519 verify failed'); return reasons; }
  if (r.stmt.party !== r.id) reasons.push(`statement party ${r.stmt.party} != ${r.id}`);
  if (r.stmt.about?.order !== ORDER) reasons.push('about.order does not match the order sent');
  if (r.stmt.about?.borough !== BOROUGH) reasons.push(`about.borough ${r.stmt.about?.borough}`);
  if (r.stmt.about?.correctBy !== CORRECT_BY) reasons.push(`about.correctBy ${r.stmt.about?.correctBy}`);
  const offer = (r.stmt.terms ?? []).find((t) => t.kind === 'offer');
  if (!offer) { reasons.push('no offer term in signed statement'); return reasons; }
  if (!Number.isFinite(offer.usd) || offer.usd <= 0) reasons.push(`bad price ${offer.usd}`);
  const windows = offer.windows ?? [];
  if (!windows.length) reasons.push('no visit windows');
  const finish = windows.map((w) => {
    const d = new Date(`${w.slice(0, 10)}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + (offer.finishDays ?? 0));
    return d.toISOString().slice(0, 10);
  }).sort();
  if (finish.length && finish[0] > CORRECT_BY) reasons.push(`earliest finish ${finish[0]} after correctBy ${CORRECT_BY}`);
  return reasons;
}

const results = [];
for (const c of CONTRACTORS) results.push(await ask(c));

const desk = new MandateDesk();
const bids = [];
for (const r of results) {
  const offer = (r.stmt?.terms ?? []).find((t) => t.kind === 'offer');
  const reasons = ruleCheck(r);
  console.log(`${r.seller} (${r.trade}): status=${r.status} licence=${r.wk.licence?.number} sample=${r.wk.sample} ` +
    `offer=${offer?.id ?? '-'} usd=${offer?.usd ?? '-'} windows=${JSON.stringify(offer?.windows ?? [])} ` +
    `hours=${offer?.hours ?? '-'} finishDays=${offer?.finishDays ?? '-'} sigVerified=${!!r.stmt} ` +
    (reasons.length ? `REJECTED (${reasons.join('; ')})` : 'eligible'));
  if (reasons.length) continue;
  const nonce = `mendby-${offer.id}`;
  const { commit } = await desk.sealBid(r.seller, offer.usd, nonce, 0, ORDER, 'USD');
  bids.push({ seller: r.seller, price: offer.usd, fees: 0, nonce, commit, currency: 'USD' });
}
const award = await desk.decide(
  { id: `mendby-${Date.now()}`, item: ORDER, ceiling: CEILING_USD, currency: 'USD',
    allowlist: CONTRACTORS.map((c) => c.seller) },
  bids,
);
console.log('bodies sent:', JSON.stringify(results.map((r) => r.sent)));
console.log('ceiling sent to any contractor:', results.some((r) => JSON.stringify(r.sent).includes(String(CEILING_USD))));
console.log('award:', JSON.stringify(award.data));
console.log('receipt chain valid:', await desk.verifyChain());
console.log('nothing booked, held or paid: offer endpoint only, sample contractors');
if (award.type !== 'AWARD') process.exit(1);
