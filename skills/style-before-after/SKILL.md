---
name: style-before-after
description: One subject in two states - a wipe handle slides across to turn "before" into "after", then the changes are listed. Use for makeovers, cleaning, design and code refactors, fitness progress, renovations, edits and restorations.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Before and after
---

# Before and after

The same frame twice. Because nothing moves except the state, the difference is the only
thing to look at.

## Look

- Draw the scene once as a function with an `after` flag, or use two pictures of the same
  size with `api.cover`. Keep the camera, layout and horizon identical in both.
- "Before" is duller: greyed colours, clutter, flat light. "After" is warmer, tidier and lit.
- A white vertical handle, 10 px wide, with a round grip and two arrows. "BEFORE" chip top
  left on dark, "AFTER" chip top right on the accent colour (`#ffd166`).

## Type

- Hook and sign-off: Anton 190 px. Chips: Archivo 900, 46 px, letter-spaced.
- Change list: Archivo 700, 44 px on dark pills, each with a numbered accent dot.

## Motion

- Hold "before" for about 2 s. Move the handle to the middle and stop for 2 s so both
  halves can be compared, then finish the wipe.
- After the wipe, list up to three changes, one every half second.
- The handle moves with ease in and out; nothing else in the scene should jump.

## For the script

Hook, before, compare, after, what changed, sign-off. In `screen` put the chip or the change
text. In `visual` describe both states in the same order (surface, light, colour) so the
two drawings line up. Be honest about time and effort: say how long the change took.
