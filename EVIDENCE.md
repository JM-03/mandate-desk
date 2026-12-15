# Evidence
- 15 Dec 2026, live from a real browser at https://jm-03.github.io/mandate-desk/ :
  mandate "San Francisco museum pass", private ceiling $80.
  MetroPass returned $79/$35/$65, CityGlide $68/$108 (5 sealed bids).
  $108 rejected over ceiling; AWARD MetroPass $35, human-required.
  Receipt hash 815a1005f9ac9b2a75c9de7a365dc8883e8f8113965d0a1a09262b929998c48e.
- Peer scan 15 Dec 2026: 138 community manifests, 125 closed, 4 open.
  Only open commerce peers: MetroPass + CityGlide (one origin, pnrs.is-a.dev).
  AgenticFab is consent-required but ships no action bridge (404), so it cannot be called yet.
- Core tests: `node test.mjs` (award cheapest valid, duplicate blocked, kill blocked).
- 15 Dec 2026 07:40 WIB, settlement live: Approve & book opened MetroPass confirmation
  window (book_experience_pass EXP-SF-02, irreversible), user confirmed on seller origin,
  Mandate Desk showed "Booked. Seller confirmation received and written to receipts."
  First attempt timed out waiting for confirmation; retry succeeded.
- Trap pack v1 (`node trap-pack.mjs`, 18 adversarial bids): first run 13/18.
  Failures published, not hidden: negative price, zero price, negative fees,
  NaN price and string price could win the arbiter. Fix: typed-fact gate in
  mandate-core.js + mandate-lib.js (finite positive price, finite
  non-negative fees, non-empty seller) before seal/ceiling checks.
  Rerun 18/18 pass; `node test.mjs` still PASS.

## Trap pack v2 (15 Dec 2026 night)
Blind run of 8 new cases: 24/26. Failures published: (1) null/garbage bid entry crashed the arbiter; (2) ceiling-leak test itself was flawed (substring matched hash digits) and was corrected to a distinctive ceiling value. Fix: typed-fact gate now rejects non-object bids. Rerun: 26/26 pass. Verify: `node trap-pack.mjs`.
