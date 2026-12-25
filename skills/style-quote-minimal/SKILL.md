---
name: style-quote-minimal
description: Quiet, elegant quote or reflection - serif type on a calm textured background with slow, minimal motion. Use for quotes, proverbs, one-idea reflections, poetry-like lines and calm motivation.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Quote minimal
---

# Quote minimal

Restraint is the style. One thought, plenty of empty space, motion slow enough to breathe with.

## Look

- Background: a single deep or pale tone with a very soft two-stop gradient, e.g.
  `#f3ede3` -> `#e9dfd0`, `#1c1b19` -> `#262320`, `#e7ecea` -> `#d6dfdc`, `#22313a` -> `#18242b`.
- One slow light: a large radial gradient at 8-12% alpha that drifts across the frame over
  the whole duration.
- Grain on every frame: `api.grain(ctx, t, 0.08)`.
- One thin ornament at most: a 2 px rule 160 px wide, or a large opening quotation mark
  in Fraunces at 500 px and 10% alpha behind the text.

## Type

- The line: Fraunces 500, 84-104 px, line height 1.22, left-aligned at `safe.x + 30`,
  max width `safe.w - 60`, vertically centred. Text colour is the ink of the palette
  (`#2a2622` on pale, `#efe7da` on deep).
- Emphasise one phrase by switching it to Fraunces 500 italic (`style: 'italic'`) or to
  the accent colour (`#b4552d` terracotta, `#c9a24a` gold). Not both.
- Attribution: Archivo 600, 38 px, letter spacing 6 px, upper case, 60% alpha, 70 px
  below the last line, after a short rule.

## Motion

- Lines appear one at a time, each over 0.9 s: alpha 0 -> 1 and 24 px of upward travel,
  `ease.outCubic`. Leave 0.5 s between lines.
- Then hold. During the hold only the light and a 1.00 -> 1.03 scale drift move.
- Exit: the whole block fades over 0.8 s.

## For the script

2-4 beats only. Split the quote at natural pauses. Leave `voice` empty if the short is
meant to be read in silence with music. Give the attribution only if the brief provides it.
