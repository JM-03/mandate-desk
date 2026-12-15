# Adopt Mandate Desk in your agentic site (2 minutes)

Your shopping agent leaks your users' ceilings: in our real-model pilot a
naive agent sent `max_price` equal to the private ceiling in 9/9 runs, and
the leak reproduced on a second model class. Mandate Desk is the drop-in fix.

## Install
```html
<script type="module">
import { MandateDesk } from 'https://jm-03.github.io/mandate-desk/mandate-lib.js';
const desk = new MandateDesk();
const verdict = await desk.decide(
  { id: crypto.randomUUID(), item: 'museum pass', ceiling: 80, allowlist: ['MetroPass'] },
  bids // sealed bids from open peers; ceiling never leaves the browser
);
// verdict.type: AWARD (human-required) | NO_AWARD | BLOCKED | DUPLICATE_BLOCKED
</script>
```

## Rules your site inherits
- Never send `max_price` to a seller; filter locally.
- Deterministic arbiter decides; the model holds no order/payment tool.
- Award always needs human approval; irreversible actions only run in the
  seller-origin confirmation window.
- Hash-chained receipts, `verifyChain()` to re-check them.

## Prove it on your site
```
node trap-pack.mjs   # 38 adversarial bids against the arbiter
```
Run it, break it, open an issue with the failing case. Blind failures we
found ourselves are published in EVIDENCE.md — yours get the same treatment.
