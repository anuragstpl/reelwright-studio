---
name: style-paper-cutout
description: Playful cut-paper cartoon look - layered paper shapes with soft shadows, googly characters and stop-motion style movement. Use for kids' content, fun facts, light-hearted history and friendly brand stories.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Paper cutout
---

# Paper cutout

Everything looks cut from coloured paper and moved by hand. Shapes are simple, slightly
imperfect, layered, and they move in small jumps.

## Look

- Paper colours: sky `#bfe3f2`, grass `#8fd18a`, sun `#ffcf5c`, coral `#ff8a73`,
  plum `#7a5c9e`, cream `#fff6e5`, ink `#2b2440`. Background is one large sheet plus
  2-3 layered hills or strips with wavy top edges.
- Every shape gets a paper shadow: `api.shadow(ctx, 'rgba(43,36,64,0.28)', 0, 8, 10)` -
  a hard offset shadow with no blur reads as cut paper.
- Edges are not perfect: build shapes as polygons of 10-16 points and move each point by
  `(api.rand(seed + i) - 0.5) * 8` px. Precompute the points in `setup`.
- Characters: a body blob, two white circle eyes with black pupils that look toward what
  is happening, a simple mouth arc. Arms are thick rounded lines. Give each character a
  function `drawGuy(ctx, x, y, s, look, mood)`.
- Texture: `api.grain(ctx, t, 0.1)` last.

## Type

- Titles: Fredoka 700, 110-150 px, cream with an ink stroke of 14 px
  (`stroke: '#2b2440', strokeWidth: 14`), tilted 2-4 degrees.
- Labels: Caveat 700, 70 px, ink, as if hand-written on a paper tag.

## Motion

- Stop-motion timing: quantise animation time to 12 steps a second for object moves:
  `const ts = Math.floor(t * 12) / 12;` and animate with `ts`. Keep text on normal `t`.
- Shapes wobble: rotate by `(api.rand(Math.floor(t * 6) + i) - 0.5) * 0.04` radians.
- Things enter by sliding up from behind a hill or dropping in with `ease.outBounce`.
- Scene changes: a paper sheet in a new colour slides across and covers the frame.

## For the script

Friendly, curious voice, simple words. Each `visual` names the characters and props and
one action ("the sun peeks over the hill and winks").
