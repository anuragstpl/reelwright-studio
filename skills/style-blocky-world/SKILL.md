---
name: style-blocky-world
description: Blocky 3D look drawn in isometric view - cube worlds, block-built characters that hop from tile to tile, and things that are built one block at a time. Use for gaming-flavoured stories, habit and progress metaphors, level and obstacle-course ideas.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Blocky world
---

# Blocky world

A world of cubes seen from above at an angle. It reads as 3D, but it is three shaded
faces per box and a careful drawing order.

## Projection

- World units are blocks. `screenX = ox + (x - y) * TW / 2`,
  `screenY = oy + (x + y) * TH / 2 - z * ZH`, with `TW = 150`, `TH = 88`, `ZH = 98`.
- Write `box(ctx, api, x, y, z, sx, sy, sz, color)`. Draw the face at `y + sy` 20% darker,
  the face at `x + sx` 40% darker, then the top in the plain colour.
- Draw far things first: sort by `x + y`, smallest first, then by `z`. Build paths that
  climb away from the camera (decreasing `x` or `y`) so higher blocks never hide the hero.

## Look

- Sky blue gradient with square clouds. Blocks are a brown box with a thin green slab on
  top; the goal block has a gold top. Keep to five or six flat colours.
- The character is boxes too: two legs, a body, two arms, a head with dark square eyes on
  both visible faces, a thin slab of hair. Its own colours, not a known game's skin.
- A flat dark quad under the character is its shadow.

## Motion

- Blocks drop in from five units up with `ease.outBounce`, just before they are needed.
- The character hops: interpolate between block centres over 0.38 s and add
  `sin(k * PI) * 0.9` to `z`; squash 30% for 0.2 s on landing; raise the arms in the air.
- Finish with a flag that grows from the top block and square confetti.

## For the script

One beat for the hook, one that covers the climb, and a pay-off. Count something on screen
as the climb goes (day, level, step). In `visual` give the path as moves ("three left,
four right") and what stands on the last block. Do not copy the characters, logos or
textures of existing block games.
