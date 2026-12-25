---
name: style-stat-reveal
description: Data-driven short - big counting numbers, animated bar and line charts, comparisons and before/after figures on a dark dashboard look. Use for statistics, money, growth, records and "by the numbers" stories.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Stat reveal
---

# Stat reveal

Numbers are the stars. Every beat shows one figure or one comparison, and the figure
counts up, grows or overtakes something while the viewer watches.

## Look

- Dark surface `#0d1117` with a faint grid: 1 px lines at 5% white every 90 px.
- One signal colour for "the number that matters" (`#3ddc97` green, `#ffb020` amber or
  `#5b8cff` blue) and a muted grey `#8b95a5` for context values. A second signal colour
  only when two things are compared.
- Charts are built from rounded bars (radius 14), 6 px lines with round caps, and dots.
  The bar or line for the key value glows: draw it twice, once with
  `api.shadow(ctx, colour, 40)`.

## Type

- The figure: JetBrains Mono 800, 220-300 px, signal colour. Units and symbols
  (`%`, `$`, `x`) at 45% of that size, baseline-aligned.
- What it measures: Archivo 700, 60 px, white, directly under the figure.
- Source or year: JetBrains Mono 500, 34 px, grey, bottom-left of the safe area.
  Only show a source that is in the brief or script.

## Motion

- Count-ups run 0.8-1.2 s with `ease.outExpo` and land exactly on the value:
  `Math.round(value * k)`. Format with `toLocaleString('en-US')`.
- Bars grow from the baseline, staggered 0.08 s; value labels ride on top of the bars.
- Line charts draw left to right with a dot leading the line.
- Comparisons: show the small value first, pause 0.4 s, then let the big one overshoot
  past it. Scale the axis during the move if needed so the difference is felt.
- When a beat ends, the chart shrinks into a small chip at the top that stays as a
  running tally.

## For the script

Give every figure exactly as it should appear (`screen`: "83%"), and say in `visual` what
it is compared with. Never invent numbers: use only figures from the brief.
