---
name: style-clay-story
description: Claymation look - soft clay characters and props on a tabletop, lit from one side and moved like stop motion. Use for fables, money and habit stories, parables, product tales and gentle comedy with two or three characters.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Clay story
---

# Clay story

Clay stories feel hand-made: round, a little uneven and never perfectly still. Keep the
set small, like a table you could reach across.

## Look

- A warm paper wall (`#efe2cc`) and a wooden tabletop across the lower third.
- Everything is a lump: an ellipse filled with a radial gradient that is 30% lighter at
  the top left and 38% darker at the bottom right, plus one small white highlight.
  Write `lump(ctx, api, x, y, rx, ry, color)` and build every object from it.
- Characters are one tall lump with two white lumps for eyes, dark pupils and a short
  arc for a mouth. Give each one a single strong colour (terracotta, teal, mustard).
- Glass is a rounded rectangle at 28% white with a bright edge. Shadows are flat dark
  ellipses on the table. Finish with `api.grain(ctx, t, 0.09)` and a light vignette.

## Stop motion

- Quantise time: `const frame = Math.floor(t * 12); const ts = frame / 12;` and animate
  everything from `ts`, so the picture changes twelve times a second.
- Add a boil: offset positions by `(api.rand(frame * 31 + n) - 0.5) * 5` px, with a
  different `n` for each object.
- Move in pops and squashes, not glides: `ease.outBack` for arrivals, a squash of 10% on
  landings, pupils that jump to a new target rather than slide.

## Type

- Fredoka 700 in dark brown for titles and counters; captions in Fredoka 600 on a brown
  plate (`api.caption` with `family: api.FONTS.round`).

## For the script

A fable in four or five beats with a narrator. Show the change with objects that pile up,
shrink or transform (coins in a jar, a candle burning down). In `visual` name the objects
and what happens to each. Keep any numbers or advice general: this is a story, not a plan.
