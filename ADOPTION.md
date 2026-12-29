# Adopt Mandate Desk in your agentic site (2 minutes)

Your shopping agent leaks your users' ceilings: in our real-model pilot a
naive agent sent `max_price` equal to the private ceiling in 100/100 completed
runs across three model classes and two tool schemas (failures excluded, pre-registered design). Mandate Desk is the drop-in fix.

## Install (complete, runnable — no placeholders)
```html
<script type="module">
import { MandateDesk, EscrowDesk, poolShares } from 'https://jm-03.github.io/mandate-desk/mandate-lib.js';
// EscrowDesk adds fund-on-award / release-on-delivery-proof; poolShares splits
// a group buy while every buyer's ceiling stays private. Same one file.
const desk = new MandateDesk();
const item = 'museum pass';

// Sellers seal bids first; the commit binds seller, price, fees and item.
// The buyer's ceiling is never an input to the seal and never sent.
async function sealedBid(seller, price, fees = 0) {
  const nonce = crypto.randomUUID();
  const { commit } = await desk.sealBid(seller, price, nonce, fees, item);
  return { seller, price, fees, nonce, commit };
}

const bids = [await sealedBid('MetroPass', 35), await sealedBid('CityGlide', 108)];
const verdict = await desk.decide(
  { id: crypto.randomUUID(), item, ceiling: 80, allowlist: ['MetroPass', 'CityGlide'] },
  bids
);
// verdict.type: AWARD (human-required) | NO_AWARD | BLOCKED | DUPLICATE_BLOCKED
// Here: AWARD MetroPass $35; the $108 bid is rejected without the seller
// ever learning the $80 ceiling.
</script>
```
Same example as a file you can run before integrating:
`node adopt-example.mjs` → `adopt-example PASS`.

## Rules your site inherits
- Never send `max_price` to a seller; filter locally.
- Deterministic arbiter decides; the model holds no order/payment tool.
- Award always needs human approval; irreversible actions only run in the
  seller-origin confirmation window.
- Hash-chained receipts, `verifyChain()` to re-check them.

## Prove it on your site
```
node trap-pack.mjs   # 60 adversarial bids against the arbiter
```
Run it, break it, open an issue with the failing case. Blind failures we
found ourselves are published in EVIDENCE.md — yours get the same treatment.

## MCP server
Any MCP client can run the arbiter locally, no dependencies:
`node mcp-server.mjs` (stdio JSON-RPC). Tools: `sealed_bid_auction`
(item, ceiling, roster, bids — ceiling stays in your process, never in
receipts) and `verify_receipts`.

## One-command check

```bash
node adopt-example.mjs   # runs the library end to end, no install
```

Worked example site (ours, labelled): examples/team-procurement/
