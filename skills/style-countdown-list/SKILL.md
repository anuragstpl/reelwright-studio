---
name: style-countdown-list
description: Numbered list or countdown - "5 things", "3 mistakes", "top 7". Each item gets a giant number, a short title and one visual, with a progress bar that keeps people watching to the end.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Countdown list
---

# Countdown list

A list is a promise: the viewer stays to see the last item. Make the count visible at all
times and make each item look different enough to feel like a new card.

## Look

- Each item is a full-frame card with its own background colour from one family, e.g.
  `#ff5d5d` `#ffb84d` `#ffe66d` `#59d98e` `#4dabf7` `#9775fa`. Text is near-black `#15151a`
  on light cards and `#ffffff` on dark ones.
- A segmented progress bar sits just under the top safe edge: one segment per item,
  12 px tall, gaps of 10 px; the current segment fills left to right over the item's time.
- The number is the hero: Anton, 520-640 px, placed top-left of the safe area and
  partly cropped by a rounded card edge, at 18% darker than the card colour.
- One simple object per item drawn with flat shapes (same rules as the explainer style),
  sitting in the lower-middle of the safe area.

## Type

- Item title: Archivo 900, 110-140 px, upper case, max 3 lines, left-aligned.
- One-line explanation: Archivo 600, 52 px, 80% alpha.
- Hook card: the count and the topic ("5 KITCHEN MYTHS") in Anton 260 px.

## Motion

- Count down (5 -> 1) unless the items build on each other. The number rolls: the old
  digit slides up and out while the new one slides in from below, 0.3 s, `ease.outCubic`.
- New card slides over the old one from the right in 0.3 s; the title follows 0.1 s later
  word by word.
- The object pops with `spring(k, 0.6)` and then loops a small idle move.
- Last item: hold 0.4 s longer, then the CTA card.

## For the script

One beat per item, 3-5 s each, plus a hook under 2.5 s and a CTA. Put the item number in
`screen` ("3. SALT THE WATER"). Order items so the strongest is last.
