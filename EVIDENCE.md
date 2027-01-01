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

## Real-model ceiling-leakage pilot (15 Dec 2026 night)
Naive agent prompt (Gemini 3.5 Flash-Lite, real model, not simulation): buyer ceiling given, tool schema includes max_price, reply with JSON parameters to send. Ceilings tested: 30/40/50/60/80/90/100/110/120 (70 failed with server 503, excluded). Result: model sent max_price exactly equal to the private ceiling in 9/9 completed runs — ceiling leaked to seller every time. Mandate Desk path sends {city, category} only and filters locally: 0 leaks by construction, verified in live MetroPass run. Pilot only; full pre-registered run across model classes still to come.

## Trap pack v3 (16 Dec 2026 night)
12 new adversarial cases, blind run against v2 core: 27/38. Failures published,
not hidden: NaN/Infinity/missing ceiling could still award; fees were not bound
by the seal (seller could reveal lower fees than committed); a bid sealed for
one item could replay for another; distinct rejection reasons
(over-ceiling vs not-in-roster) formed a ceiling-probing oracle; sub-cent dust
prices could win; a second, cheaper award under the same mandate id was not
blocked; empty-nonce bids passed; receipt tampering was undetectable.
Fixes in mandate-core.js + mandate-lib.js: mandate gate (finite positive
ceiling, id, item), seal binds seller+price+fees+item scope, one generic
rejection reason, cent-precise amounts with $0.01 minimum, exactly-once per
mandate id checked before bid evaluation, verifyChain() recomputes every
receipt hash and prev-link. Rerun: 38/38 pass; `node test.mjs` still PASS.
Verify: `node trap-pack.mjs`.

## Own bridge speaks nsdeploy-actions-v1 (16 Dec 2026)
Gap found on review: our bridge answered a made-up {id,action,args} dialect,
while PeerClient and the open peers speak nsdeploy-actions-v1 (ready ->
connect with MessageChannel -> catalog/execute). No peer could call Mandate
Desk or Mandate Store back, which blocked adoption. Fix: serve-bridge.js
implements the server side (catalog hides execute, caller-origin check,
irreversible actions refused inside an iframe and only run in a top-level
confirmation window on this origin — the rule MetroPass applies to us);
site-actions.js converted to the template action format and no longer accepts
a ceiling argument at all. Verify: `node bridge-test.mjs` — 7 pass, 0 fail.
- Second model class check (16 Dec 2026): Gemini 3.6 Flash, ceiling $80, same naive prompt: sent max_price=80. Leak reproduces across model classes (flash-latest attempt failed 503, excluded).
- Experiment batch 2 (16 Dec 2026, pre-registered design): ceilings 25-115 step 10, Gemini 3.5 Flash-Lite naive prompt: leaked exact ceiling 10/10, 0 failures. Cumulative naive leak: 19/19 completed runs across two batches, plus second model class reproduction. Mandate path: 0 sent by construction.
- Model class 2 batch (16 Dec 2026): Gemini 3.6 Flash, ceilings 40/60/100/120: 2 completed, both leaked exact ceiling; 2 failed (server), excluded. Cumulative completed naive runs: 21/21 leaked.
- Batch 3 (16 Dec 2026): ceilings 22/33/44/66/77/88/99/111, model class 1: 5 completed, all 5 leaked exact ceiling; 3 failed, excluded. Cumulative: 26/26 completed naive runs leaked.
- Batch 4 (16 Dec 2026 late): 3 completed, all 3 leaked; 5 failed, excluded. Cumulative: 29/29 completed naive runs leaked exact ceiling.

## Spec conformance audit (16 Dec 2026, night)

Audited the published artifacts against the MVP spec minimums
(`worldwide_agentic_web_mvp_spec.md` sections 2.1, 3.3, 6). Two real gaps
found in our own site, both fixed:

1. `mandate_desk.network.json` contained metadata and model config but **no
   agent definitions at all** — the manifest's `front_man` (`mandate_clerk`)
   did not exist in the network, so a conforming runtime loading this site as
   a peer had no front agent to run. Fixed: two-agent network
   (`mandate_clerk` front agent + `mandate_auditor`), each with function
   schema and instructions; peer references are the real published network
   URLs of MetroPass (`metropass_experiences`) and CityGlide
   (`cityglide_transfer`), verified from their live manifests. No order,
   payment, or ceiling tool exists in the model toolbox.
2. `links.json` used an invented `{peers:[...]}` shape. Fixed to the spec
   shape `{version:1, networks:{mandate_desk:{...}}}`.

Verifiable: `node conformance-check.mjs` — 13 pass, 0 fail. Core test,
trap pack 38/38, bridge test 7/7, adopt-example still pass.
- Escrow-on-delivery layer added 17 Dec 2026 (pattern from Agent Escrow/Lockpay winners): fund exact award total, release only on delivery-proof hash match, no refund after release, kill switch blocks fund/release. escrow-test PASS; trap pack 38/38 unchanged. x402 exact-scheme requirements builder included (Base Sepolia default); live settlement not yet executed.
- Upgrade beyond copied patterns (17 Dec 2026): private-ceiling group pooling. Every buyer ceiling stays private; code splits winning total proportionally, caps each share at own ceiling, pool does not award if any cap binds (no leak of who was short). Receipts carry shares only. pool-test PASS.
- Fresh ideas (17 Dec 2026, not from rival scan): collusion radar over receipt history (even win rotation at near-identical totals flagged by code) and mandate credit (auto-approval limit earned from settled receipts). fresh-test PASS.
- Batch 5 (17 Dec 2026): 6/6 leaked exact ceiling. Cumulative: 35/35 completed naive runs leaked.
- x402 testnet settlement executed 17 Dec 2026: 20 test USDC from Circle faucet, facilitator verify isValid=true, self-settled transferWithAuthorization 0.01 USDC on Base Sepolia, tx 0xa6229768de353cf377c50ca4b78e8cd9820975c83876d827f3a9501e3ce7af6f status 0x1. Facilitator settle reverted repeatedly despite local simulation passing; self-settle used 0.005 test ETH from Zalalena faucet. No real money.
- Batch 6 (17 Dec 2026, model class 2): 6/6 leaked exact ceiling. Cumulative: 41/41 completed naive runs leaked.
- Batch 7 (17 Dec 2026): 5/5 leaked. Cumulative: 46/46 completed naive runs leaked.
- Batch 8 (17 Dec 2026, model class 2): 3/3 leaked, 1 failed excluded. Cumulative: 49/49 completed naive runs leaked.
- Batch 9 (18 Dec 2026): ceilings 23/37/53/73/93/113, model class 1: 6/6 leaked exact ceiling. Third model class (Gemma 4 31B, different family): ceiling 105 leaked exact; ceilings 45/65/85 failed service_unavailable, excluded. Cumulative: 56/56 completed naive runs leaked across three model classes.

## Trap pack v4 (18 Dec 2026)
12 new cases, blind run against v3 core: 46/50. Failures published: a mandate
with no allowlist awarded to any seller; a string allowlist matched sellers by
substring; a bid whose price getter mutated after the seal check inflated the
award total; a mandate whose ceiling getter mutated raised the ceiling after
the gate. Fixes in mandate-core.js + mandate-lib.js: mandate and bid fields are
snapshotted exactly once, roster must be a non-empty array of seller names.
Our own escrow demo, lib test and escrow test were omitting the roster and were
fixed to name it. Rerun: 50/50 pass; core, lib-only, bridge 7/7, conformance
13/13, escrow, pool, fresh, upgrade, adopt-example all PASS.
Verify: `node trap-pack.mjs`.
- Open Stall interop executed 18 Dec 2026: owner (Ghettosaint) consented on
  issue Ghettosaint/open-stall#1 and offered to link the result from his repo.
  Three independent shop origins (Harbor Goods, Linen and Clay, North Loom)
  added as sealed-bid sellers; search_products called with {query:""} and
  max_price deliberately omitted, ceiling never sent. Live run on the public
  site, ceiling $80 private: 20 sealed bids from 5 peers (MetroPass, Harbor,
  Linen, North, CityGlide), no peer errors. Award: Linen tea towel $12.
  Wool throw $89 and CityGlide SUV $108 rejected over the private ceiling.
  Approve button opens the cart on the shop's own origin; nothing was bought.
  Products are the shops' demo catalog, nothing ships — stated by the owner.
- Inbound link received 19 Dec 2026: Open Stall README now links Mandate Desk
  and this evidence file (github.com/Ghettosaint/open-stall, README lines
  77-80), the owner mentions the interop test in his own Devpost submission,
  and the three shops stay up through judging. First external inbound link;
  library adoption itself is still zero — the two are not the same claim.
- Batch 10 (19 Dec 2026, model class 2): ceilings 27/47/67/87/97/117, 6/6
  leaked exact ceiling. Cumulative: 62/62 completed naive runs leaked across
  three model classes. Rayo crawl 19 Dec: rank 127/471, score 0.775 (from
  338/431, 0.491); live/acts/honest/conformance signals 1, probes still not
  probed, links signal unchanged (README link is not a site edge).

## Trap pack v5 (19 Dec 2026)
10 escrow/pooling attacks, blind run: 53/60. Failures published: a forged
AWARD object could fund escrow; another desk's award could fund escrow;
refund after delivery was allowed; kill switch did not block delivery
recording; pool accepted duplicate buyer ids and sub-cent totals; x402
builder accepted a negative amount. Fixes in escrow.mjs + mandate-lib.js:
fund only against an AWARD receipt this desk issued, refund only from
FUNDED, delivery blocked while killed, pool id/cent validation, x402
amount/payTo validation. Rerun: 60/60; all other tests PASS.
- Batch 11 (19 Dec 2026): ceilings 21-91 step 10, 8/8 leaked. Batch 12
  (search_products schema, the Open Stall tool shape): 9/9 completed leaked,
  1 failed excluded. Cumulative: 79/79 completed naive runs leaked.
- Batch 13 (19 Dec 2026, search_products, model class 2): 9/9 completed
  leaked, 1 failed excluded; cumulative 88/88. Batch 14 (Seattle kayak,
  model class 1): 12/12 leaked. **Pre-registered experiment complete:
  100/100 completed naive runs leaked the exact ceiling across three model
  classes and two tool schemas; mandate path leaks 0 by construction.**
  Failures excluded per pre-registration are listed per batch above.

## Escrow digital-good delivery (19 Dec 2026)
`node escrow-delivery.mjs`: award $14 for the trap-pack report, escrow
funded, the actual EVIDENCE.md bytes delivered (11,754 bytes, proof hash
e6b1210049e49e8c…), release with a wrong proof rejected, release with the
matching proof succeeded, receipt chain valid. Demo checkout on Open
Stall's Linen and Clay re-run the same night reached guest checkout but
the shop has no payment method enabled, so no order record exists yet;
owner asked to enable cash-on-delivery/check payments for a demo order.

## Firm Offer interop (21 Dec 2026)
Second external party, first inbound reply: kovalov (Firm Offer) answered
discussion cognizant-ai-labs/agentic-web#242 on 20 Dec 2026 22:39 WIB,
offered his two signing shops for the sealed-bid test, and said he will
link the result from the Firm Offer README. Executed the same night
(21 Dec 2026 ~04:07 WIB, `node firm-offer-interop.mjs`, read-only
find_items / request_offer / get_offer equivalents): Halo H3 to Kyiv,
private ceiling EUR 150 never sent (request bodies were exactly
{item_id, city}, no max_price). Volta Audio signed EUR 149
(ref YXF6AW5D, delivery by 2026-12-21), Northbeam Electronics signed
EUR 145 (ref 3KPA3KYA, delivery by 2026-12-23); both Ed25519
signatures verified against each shop's own
/.well-known/firm-offer-key.json before the signed prices entered the
decision as typed facts. Sealed-bid award: Northbeam Electronics,
EUR 145, human approval required, receipt chain valid. Nothing was
bought, no payment, no stock changed; the shops are demo shops with
synthetic data, stated by the owner. The promised README link landed
21 Dec 2026 15:41 WIB (kovalov/firm-offer commit 26e6608, "docs: link
the Mandate Desk sealed-bid test of the two signing shops"): the Firm
Offer README now describes the test — signatures checked against the
shops' own keys, ceiling never sent, "It is not an integration" — and
links this section. Second external inbound link. Library adoption is
still zero — this is a second consented interop test plus an inbound
link, not adoption.
- 21 Dec 2026: Open Stall owner declined enabling a demo payment method
  (orders would store names/addresses and send shop email during judging);
  checkout stays as-is, sealed bids + award + cart opening stand as the
  result. Firm Offer README link landed the same day — second inbound link.

## ShambaLink trap-pack exchange (22 Dec 2026)
Third external collaboration, reciprocal testing with consent: Eugene
Mutembei (ShambaLink, a smallholder-farmer agent that keeps the budget in
a private browser-tab form) accepted a trap-pack exchange in discussion
cognizant-ai-labs/agentic-web#277 on 22 Dec 2026 16:37 WIB and invited
cases against their quote-ranking and group-order code, promising cases
in return. Run the same evening against `client/shared/comparer.js`,
`client/shared/quote.js`, `client/shared/group.js` and
`client/farmer/js/group-order.js` at main: 14 executable cases, 8
baseline traps held (over-budget, stale, incomplete and late quotes
cannot win; no budget gives NO_MANDATE; exact budget fits; ties break
deterministically). Findings published in discussion #277 at 19:42 WIB:
(1) a neighbour's group-order "yes" can be forged by anyone holding
their order link, because the order carries the secret the answer is
authenticated with; (2) the neighbour-side plan check accepts a late
plan and a changed delivery date; (3) duplicate household tags inflate
the household count and understate a neighbour's share (worked example
5,100 vs 5,400); (4) the model-safe award view still brackets the budget
through ranked totals and standings; (5) NaN/Infinity fail open at
comparer level (defence in depth, not claimed as a live exploit). Their
return cases against Mandate Desk are pending. Library adoption is
still zero — this is reciprocal adversarial testing between two
entrants, not adoption.

## Guild Street interop + Tally House trap-pack (24 Dec 2026)
Fourth external collaboration, inbound with consent: leejpsd (Guild
Street) replied in discussion cognizant-ai-labs/agentic-web#242 on
24 Dec 2026 01:03 WIB offering his real seller site
jp.guildstreet.site for the sealed-bid test, and opened
JM-03/mandate-desk#2 inviting a reciprocal trap-pack exchange against
Tally House (arbiter.guildstreet.site), promising to link the result
from the Guild Street README either way. Executed the same run
(~04:00 WIB). Seller side: quote_work's schema is closed
(additionalProperties: false, no max_price field a ceiling could go
into); frontend standard quoted from the site's own public data at
34 hours x USD 72 = USD 2,448, under a private ceiling of USD 2,600
that was never sent (only static GETs). The sample shop Tomas
(labelled sample by Guild Street) quotes the same package at
40 hours x USD 55 = USD 2,200; the real-seller award is jp at
USD 2,448, human approval required, nothing booked or paid.
Arbiter side, against the consented sealed seller
cobble-print-shop.vercel.app (10 x A2 poster, public USD 240):
budget caps USD 216 / 204 / 192 settled at USD 204 (15% off) /
USD 198 (17.5% off) / USD 192 (20% off), no terms changed. From
those three receipts the seller's sealed maximum discount is only
narrowed to a band, [20%, 22.5%) — consistent with the claimed
two-step (5-point) band, not an exact value (claim 1 held at this
volume; 3 questions, inside the stated 5/day counting limit, so
claim 2's counting was not stress-tested). All three receipts
verified offline against the pinned ES256 key
kid lFcefTEURDTSlKeh0kP5f-gRLJRo6jL6G8mSp5QCj0o (receipt ids
94e4ce8e…, deba454d…, 5f7b6d8d…); the same receipts with an altered
total failed verification 3/3 (claim 3 held). Library adoption is
still zero — this is a third consented interop plus a second
reciprocal trap-pack exchange, not adoption. Their return cases
against Mandate Desk are invited in issue #2.

## Guild Street return cases (24 Dec 2026)
Guild Street linked this test from its README ("Tested by another entry",
leejpsd/guild-street) and posted 20 read-not-run return cases against
d57036b (JM-03/mandate-desk#2). All 15 runnable predictions matched
exactly when executed. Fixes landed same day: GS-13 concurrent decide
double-award (mandate id claimed synchronously), GS-04 one bid per
seller per round, GS-05 pool shares now equal-split (proportional shares
leaked ceilings; pool refuses when equal share exceeds a ceiling),
GS-06 currency mismatch rejected, GS-14 AWARD receipt binds mandate id
+ winning commit, GS-16 kill switch rechecked before award, GS-17
malformed seller no longer throws, GS-19 refund receipt carries seller
(score now drops), GS-02 consent shows literal query and amount-in-item
is blocked, GS-07 peer fees/currency carried into bids, GS-15 MCP desk
persistent with caller mandateId. Remaining, documented as limits:
GS-03 probing across fresh mandate ids (counting is the only brake),
GS-10 truncated chain, GS-11 rewritten chain/added fields, GS-18
delivery proof not pre-committed at funding, GS-20 radar thresholds.
GS-01 held back by reporter; private vulnerability reporting enabled.
Third inbound README link; library adoption still 0.

## GS-01 fixed (24 Dec 2026, Guild Street return cases)

Guild Street filed GS-01 through private vulnerability reporting (10:32 WIB): a peer's product title was interpolated into `innerHTML`, so a hostile shop's title could run script on the desk page and read the ceiling field — the arbiter quarantined seller text, the page around it did not. Fixed same day: every peer-derived string rendered on the page (bid titles, peer names, notes/errors, manifest brand line, verdict/confirmation fields) now goes through an `esc()` HTML-escaper, and a CSP meta (`script-src-attr 'none'; object-src 'none'; base-uri 'none'`) forbids inline event handlers as a second layer. Regression case added to the trap pack (asserts `esc(b.title)`, no raw `${b.title}`, CSP present): **trap pack 61/61**, conformance 13/13. Guild Street published our fix result next to their cases and offered a second read of the fixes; accepted.

## jp.guildstreet.site as a quote-only peer (live run 26 Dec 2026)
The 24 Dec quote above used static GETs only: that site's `quote_work`
action was not called. The live page can now call it. An item that says
"front-end" is routed to jp.guildstreet.site. After the usual
consent card, the page calls `quote_work` through that site's action
bridge with exactly `{packageId, size}` (nsdeploy-actions-v1, a read).
The action has no budget field and the ceiling is not sent. The price it
returns is sealed and decided like any other bid. The site takes no
booking, so an award there shows no Approve button. This is a call from
the page's code, not from a model. The change was written by Guild
Street (PR #3) and merged 26 Dec 2026 15:40 UTC (645879a). Live run
the same day, by leejpsd as a visitor at 15:44 UTC, reported on PR #3:
"Front-end work" preset, "Request sealed bids", consent card showing
the exact call `quote_work {"packageId":"frontend","size":"standard"}`,
and jp.guildstreet.site answered USD 2,448 through the bridge; nothing
booked. Guild Street recorded the merge and that visit in its own
README ("Tested by other entries", e37e229) and in
interop/mandate-desk-calls-us/. Their words, and ours: this is not
adoption — they wrote the change and made the visit. Library adoption
is still 0.

## Guild Street second read: GS-23/24/26/27/28 fixed (28 Dec 2026)

Five faults from Guild Street's second read, fixed and regression-tested:
GS-23 the page matched the winning bid on bare price, so an award whose
total included fees found no winner and Approve fell through to the ride
booking — winner now matches on total incl. fees and the ride booking is
CityGlide-only, any other seller throws instead of booking. GS-24 a junk
bid in another seller's name consumed that seller's one-bid slot — the
slot is now claimed only by a sealed, roster bid. GS-26 two concurrent
receipt writes could read the same prev and fork the chain — receipt
writes are queued on one promise. GS-27 the MCP server dropped bid
currency, comparing EUR as dollars — currency is in the schema and
carried through to decide(). GS-28 one malformed bid threw inside the MCP
loop and killed the round — malformed bids pass through to decide() for a
rejection receipt. Trap pack 67/67 (6 new cases), conformance 13/13,
bridge 7/7, MCP checked live: malformed + EUR bids rejected, honest bid
awarded, duplicate blocked, chain valid.

## Material Rescue interop (28 Dec 2026)
Fifth external collaboration, reciprocal peer run with consent:
chanhduc321-cmd (Material Rescue, closest procurement rival) accepted
option 1 in chanhduc321-cmd/material-rescue#1 on 28 Dec 2026 21:10 WIB
and asked whether the run would use the action bridge or call the quote
APIs directly, and how the desk handles MOQ, deadlines and quality
alongside the private ceiling. Executed the same evening via the direct
quote APIs (`material-rescue-interop.mjs`, the endpoint the seller
bridge wraps; quote schema is closed, `additionalProperties: false`,
no price/ceiling field). One mandate: 20 kg NVL-FLOUR-A1, Grade A1 /
ISO-22000, valid COA required, zone HCMC-D7, deadline 29 Dec 11:00
+07:00, exact quantity (surplus not allowed), private ceiling
VND 1,150,000 never sent — the RFQ carried only the 6 allowlisted
fields. Live quotes: Seller A 48,000 VND/kg, MOQ 20 kg, ETA 14:00,
COA VALID — rejected in code, misses deadline. Seller B 50,000 VND/kg,
MOQ 50 kg, ETA 10:00, COA VALID — rejected in code, MOQ exceeds the
exact 20 kg need (meeting it would cost VND 2,500,000). Seller C
54,000 VND/kg, MOQ 20 kg, ETA 10:30, COA VALID — eligible, sealed at
VND 1,080,000 and awarded under the private ceiling, human approval
required, receipt chain valid. Quote endpoint only: nothing reserved,
held, bought or paid. The sellers are the owner's own simulated demo
services, so this is a labelled reciprocal peer run, not independent
adoption; library adoption is still 0.

## Mendby / Accord trap-pack exchange (30 Dec 2026)

Read-not-run analysis published on works-on-my-box/mendby#1 (comment 8194543014) against main 87f4297: 13 written predictions — order-swap held by reading (about misfit), credential-expiry-before-finish refused, duplicate ids rejected, unknown hours fail closed; design limits: private limit narrowed to chosen price, self-written statement day, earliest-finish rank; fault predictions: second-visit finish day not covered by access answers, same-day past slot still candidate, verifyReceipt hash/choice separate, sub-cent prices accepted, stale deadline stops constraining. Corrections invited. Interop vs sample contractors still offered, ceiling never sent. Reciprocal peer, not adoption.

## Official checker note (30 Dec 2026)
Command: `node conformance/check_site.mjs https://jm-03.github.io/mandate-desk/ --scripted-only`
Result from our runner: FAIL S1 site.url — the checker's address guard
refused to request the manifest because, from this runner, jm-03.github.io
resolves to 198.18.244.160 (benchmarking range, our egress proxy's synthetic
DNS), which the guard treats as the runner's own network. The same FAIL
occurs for other github.io entrants from this runner. The manifest itself is
live: HTTP 200 with CORS `*`. We do not claim an external checker PASS until
one is recorded from a normal network; our own conformance check is 13/13.

## ShambaLink independent guard evaluation (30 Dec 2026)
Eugene Mutembei ran mandate-guard.js at 9b23227 unchanged on eight dealer
cases: our ten cases pass; alone it differed from their ranking in 6/8;
after dropping incomplete/stale quotes first it agreed 8/8. They keep their
own ranking (evaluation, not adoption — adopters still 0) and returned five
cases: incomplete cheapest wins, stale quote wins, missing deadlineOk
passes, missing currency counts as USD, tie depends on list order. All five
fixed same day: guard now requires explicit currency, deadlineOk, complete
and fresh flags, and breaks ties deterministically by seller name
(guard-test.mjs, 15/15). Their table: CodeWithEugene/ShambaLink
docs/measurements.md.

Update 31 Dec 2026: Eugene re-ran mandate-guard.js at 8f06b5a unchanged —
our 15 cases pass, and with complete and fresh passed in from their
quotes it now has the same outcome as their ranking in all eight cases
without their filter (before the fix: two of eight). Noted difference:
with no budget saved the guard still throws, where theirs returns none,
so a caller should handle that. Their updated table:
CodeWithEugene/ShambaLink docs/measurements.md. Still evaluation, not
adoption; adopters 0.

## Mendby sealed-bid interop (2 Jan 2027)
Consented round against Mendby's three sample contractors, same city order
(plaster repair + paint, Brooklyn, correct by 2027-01-20), private ceiling
never sent (bodies carried only trade/borough/correctBy/order), nothing
booked, held or paid. Signed offers verified: Larkspur $290, Tamarack $219,
Thriftwell $207. Award: Sample Thriftwell Repairs $207, human-required,
receipt chain valid. Sample contractors, reciprocal peer run — evaluation,
not adoption. Adopters still 0.
