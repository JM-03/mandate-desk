# Safety model
- Private ceiling is never sent to peers. Shop APIs that ask for max_price are queried without it; filtering is local.
- Seller text is quarantined: only typed quotes (seller, title, price) reach the arbiter.
- Deterministic code decides: ceiling incl. fees, seller roster, seal hash, duplicate mandate, kill epoch.
- The model holds no order/payment tool. Awards are human-required; irreversible peer actions run only in the seller's own confirmation window.
- Kill switch latches an epoch; later negotiations are blocked until reset.
- Every award/block is a hash-chained receipt, reproducible offline with `node test.mjs`.
