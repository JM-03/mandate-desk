// Mandate Guard — standalone buyer-side offer check. No model, no network.
// The ceiling is an input to this local function only; nothing is transmitted.
// MIT licensed. Part of Mandate Desk: https://github.com/JM-03/mandate-desk
export function checkOffers({ ceiling, currency = 'USD', sellers = null, offers = [] }) {
  if (!(typeof ceiling === 'number' && Number.isFinite(ceiling) && ceiling > 0))
    throw new Error('ceiling must be a positive number');
  const checked = offers.map((o) => {
    const fees = o.fees ?? 0;
    const total = (o.price ?? NaN) + fees;
    const reasons = [];
    if (!Number.isFinite(total) || o.price <= 0 || fees < 0) reasons.push('invalid-price');
    if (!o.currency) reasons.push('missing-currency'); else if (o.currency !== currency) reasons.push('wrong-currency');
    if (sellers && !sellers.includes(o.seller)) reasons.push('unknown-seller');
    if (o.deadlineOk !== true) reasons.push('deadline-unconfirmed');
    if (o.complete !== true) reasons.push('incomplete-quote');
    if (o.fresh !== true) reasons.push('stale-quote');
    if (o.moqOk === false) reasons.push('moq-exceeds-requirement');
    if (Number.isFinite(total) && total > ceiling) reasons.push('over-ceiling');
    return { seller: o.seller, price: o.price, fees, total, currency: o.currency ?? null,
             eligible: reasons.length === 0, reasons };
  });
  const eligible = checked.filter((c) => c.eligible).sort((a, b) => a.total - b.total || String(a.seller).localeCompare(String(b.seller)));
  return { award: eligible[0] ?? null, checked,
           approval: eligible[0] ? 'human-required' : 'no-award' };
}
