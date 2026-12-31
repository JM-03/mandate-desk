# Mandate Desk

**Get competing offers without revealing what you're willing to pay.**

Mandate Desk is a browser-based procurement desk for the open agentic web.
It collects offers from independent websites, checks them against private
purchasing requirements, and produces a reviewable decision before human
approval. The spending limit never leaves your browser.

Live: https://jm-03.github.io/mandate-desk/ ·
[Evidence](EVIDENCE.md) · [Adopt the library](ADOPTION.md) ·
[Safety model](SAFETY.md)

| Evidence | Result |
|---|---|
| Naive-agent ceiling disclosures | **100/100** completed runs |
| Adversarial trap pack | **67/67** |
| Consented external interops | **4** |
| Inbound README references | **3** |
| Independent adopters | **0** — ShambaLink independently evaluated the guard 30–31 Dec (re-ran it unchanged at 8f06b5a: 15/15 cases pass, agrees with their ranking 8/8 with completeness/freshness passed in), evaluation not adoption |

## The problem, measured
Shopping agents are handed your budget and a tool schema with `max_price`.
In a pre-registered real-model experiment across three model classes and
two tool schemas, the naive agent sent `max_price` exactly equal to the
private ceiling in **100/100 completed runs** (server failures excluded).
Every seller learned the most you would pay.


Comparative check (30 Dec 2026, preregistered): in free-text negotiation,
exact disclosure was rare — naive 2/30, privacy-instructed 1/30, Mandate
Desk 0 by construction. The large leak is the structured `max_price` field
above, which a privacy instruction cannot remove and local enforcement can.
See comparative-preregistration.md.

## What Mandate Desk does
1. You set a mandate once: item, city, private ceiling. The ceiling never
   leaves your browser.
2. Independent agentic shops (other people's open peers) return sealed bids.
3. Deterministic code — not a model — decides: seal check, typed-fact gate,
   ceiling incl. fees, provenance roster, exactly-once, kill switch.
4. Award is human-required. The model never holds order or payment tools.
5. Every step lands in a hash-chained receipt you can re-verify.
6. Escrow-on-delivery: funds release only when delivery proof hash matches;
   seller score and buyer mandate credit are computed from receipts only.
7. Private-ceiling group pooling: every buyer's ceiling stays private,
   shares are capped per buyer, and the pool does not award if any cap binds.
8. Collusion radar flags even win-rotation at near-identical totals.

Proven live 15 Dec 2026 against MetroPass + CityGlide (open peer policies):
5 sealed bids, $108 rejected over an $80 ceiling that was never sent,
award $35, booking settled in the seller-origin confirmation window.

Proven against other people's shops, with consent, twice: Open Stall
(18 Dec, three independent shop origins — 20 sealed bids from 5 peers,
$89/$108 bids rejected over a private $80 ceiling that was never sent,
award $12, cart opened on the shop's own origin, nothing bought) and
Firm Offer (21 Dec, two signing shops — signed offers EUR 149 / EUR 145
verified against each shop's own Ed25519 key, award EUR 145 under a
private EUR 150 ceiling that was never sent, nothing bought). Both
owners link this result from their own READMEs. On 22 Dec a third
entrant, ShambaLink, accepted a reciprocal trap-pack exchange: 14 cases
against their quote-ranking and group-order code, 8 baseline traps held,
findings published in the challenge discussion (forgeable neighbour
"yes", late-plan acceptance, duplicate-tag share understatement, budget
bracketing in the model-safe view). Their return cases arrived 30 Dec:
they ran `mandate-guard.js` unchanged on eight dealer cases, it differed
from their ranking in 6/8, and the five cases they returned were fixed
the same day (guard now requires explicit currency, deadline, complete
and fresh flags; deterministic tie-break; guard test 15/15). On 31 Dec
they re-ran the fixed guard at 8f06b5a: 15/15 pass, and with complete
and fresh passed in from their quotes it agrees with their ranking in
all eight cases without their filter. Evaluation, not adoption — they
keep their own ranking, and adopters are still 0.
On 24 Dec a fourth entrant, Guild Street, consented to a sealed-bid test
against its real freelancer site (jp $2,448 under a private $2,600 ceiling
that was never sent, nothing booked) and a reciprocal trap-pack exchange:
their 20 return cases found 11 faults, all fixed the same day, including a
privately filed page-rendering hole (GS-01) closed with escaping + CSP;
their second pass is being answered in the open. Three entrants now link
this evidence from their own READMEs. Library adoption is still zero;
interop, inbound links and reciprocal testing are the claim, not adoption.
Full record: [EVIDENCE.md](EVIDENCE.md).

## Verify it yourself (one command)
```
node trap-pack.mjs   # 67 adversarial cases, blind failures published in EVIDENCE.md
node test.mjs        # award / duplicate / kill
node bridge-test.mjs # own bridge speaks nsdeploy-actions-v1, irreversible refused in iframe
node lib-test.mjs    # adopter path: award > escrow > delivery proof > release, pooling
```

## Use it in your site
`mandate-lib.js` is the drop-in library: arbiter, peer client, escrow-on-delivery,
private-ceiling group pooling, seller score, collusion radar and mandate credit
in one import. `node lib-test.mjs` proves the whole flow from that file alone.
`SAFETY.md` states the threat model. Peers must be open/consent — Mandate
Desk never asks closed sites to open, and never sends `max_price`.

Built for the Open Agentic Web Challenge with Lucy.
