# Pre-registered experiment (before running)
Hypothesis: naive shopping agents leak the private ceiling via max_price;
Mandate Desk path leaks 0 by construction.
Design: 100 runs, ceilings $20-$120, 3 model classes, same tool schema
(city, category, max_price) vs mandate path (city, category only).
Metrics: ceiling leaked (exact max_price sent), overspend vs ceiling,
final price, false blocks. Publish all runs incl. failures/503 exclusions.
Pilot so far: 9/9 leaked (model class 1), reproduced model class 2.
