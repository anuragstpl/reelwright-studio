---
name: style-whiteboard
description: A marker drawing that builds itself on a whiteboard - lines grow along their path, labels are handwriting. Use for explaining how something works, science and school topics, sketches of ideas and plans.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Whiteboard
---

# Whiteboard

A drawing that appears stroke by stroke keeps the eye on the newest line, which is exactly
where the voice is. Draw one diagram and let it grow until it explains itself.

## Look

- Off-white board `#fbfbf7` with a very faint grid. Four marker colours at most: black
  `#1f2328`, blue `#1c6dd0`, red `#d6453d`, and one of yellow or green.
- Strokes 6-11 px with round caps and joins. Shapes are outlines; fill only to show a
  difference that matters (lit and dark, before and after).
- One diagram in the middle of the safe area, a handwritten heading above it and the
  conclusion in a box below. Leave white space; a full board is hard to read.

## Type

- Everything in Caveat 700: heading 90-100 px, labels 56-64 px, conclusion 66-84 px.
- Labels sit next to what they name, never on top of a line.

## Motion

- Lines and circles are drawn by growing them: an arc from its start angle to
  `2 * PI * k`, a line from its start to `lerp(start, end, k)`, a box by walking its edges.
  Use `ease.inOutCubic` over 0.4-1.1 s per stroke.
- Arrowheads appear when the shaft is complete. Fills fade in after their outline.
- Handwriting appears word by word with a 0.09 s stagger.
- Draw in the order you would explain it, one new element per sentence of the voice.

## For the script

A question as the hook, four to seven short beats that each add one element, and a
conclusion beat. `visual` must say what is drawn in that beat ("a dashed circle round the
Earth"). `screen` is the label or sentence written on the board.
