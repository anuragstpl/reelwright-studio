---
name: style-explainer
description: Clean animated explainer - simple drawn diagrams, icons and labels that build up step by step while a calm narrator explains how something works or how it came to be. Use for how-it-works, origins of inventions, science and history.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Explainer
---

# Explainer

One idea per beat, drawn in front of the viewer. The picture is a diagram that grows:
each beat adds, moves or transforms something so the viewer always sees cause and effect.

## Look

- Background: one calm tone for the whole short, e.g. cream `#f5efe2`, mist blue `#e8f0f4`
  or night `#14202b`. Add a faint dot grid (4 px dots every 60 px at 6% alpha).
- Palette of five: background, ink (`#1d2733` on light, `#f4efe6` on dark), two object
  colours (e.g. `#2f80ed`, `#f2994a`) and one alert colour (`#eb5757`) used once or twice.
- Objects are flat shapes with a 6-8 px ink outline and rounded joins
  (`ctx.lineJoin = 'round'`). No gradients, no shadows except one soft contact shadow.
- Draw real things simply: a fridge is a rounded rectangle, a line across, two handles; a
  person is a circle on a capsule. Build each object as its own function
  `drawFridge(ctx, x, y, s, k)` where `k` (0..1) is how far it has appeared.

## Type

- Beat title: Archivo 800, 84-110 px, ink colour, at the top of the safe area, left-aligned.
- Labels on the diagram: Fredoka 600, 44-52 px, each with a short leader line to its object.
- Numbers and years: JetBrains Mono 700.

## Motion

- Lines draw themselves: animate `ctx.setLineDash([len, len])` with `lineDashOffset = len * (1 - k)`.
- Objects pop in with `ease.outBack` on scale, 0.35 s, staggered 0.12 s.
- Between beats the camera moves instead of cutting: translate/scale the whole diagram
  group over 0.5 s with `ease.inOutCubic` so the next part comes into view.
- Arrows show cause and effect: draw the shaft first, then the head.
- Idle motion: objects bob 4-6 px on `Math.sin(t * 2 + i)`.

## Layout

- Top 25% of the safe area: the beat title. Middle 55%: the diagram. Below: captions.
- Use `api.caption` for the narration with `bg` set to the ink colour at 0.8 alpha.

## For the script

Structure: hook question -> life before -> the problem -> the idea -> how it works ->
what changed. `visual` must name the objects to draw and what changes ("the ice block
shrinks to a puddle while the clock hand turns").
