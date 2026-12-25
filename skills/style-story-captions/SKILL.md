---
name: style-story-captions
description: Narrated story with large word-by-word captions over moody animated backdrops. Use for short stories, parables, "what if" scenarios, personal lessons and motivation told in the first or third person.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Story captions
---

# Story captions

The viewer listens to a story and reads along. The captions are the foreground; behind
them a slow, abstract scene sets the mood and shifts with the story.

## Look

- Backdrops are atmospheric and soft, built from 3-5 large blurred shapes
  (draw circles on an offscreen canvas in `setup`, or use radial gradients) that drift.
  Mood palettes: dusk `#1b1035` `#5b2a86` `#ff7b54`; forest `#0c1f1a` `#1f5f4a` `#e6d28a`;
  dawn `#22304a` `#e98a6b` `#ffd9a0`; night rain `#0a0f1c` `#1e3a5f` `#8fb8de`.
- Change palette when the story turns (the `turn` beat): cross-fade over 1 s with `api.mix`.
- Add one simple silhouette per act if it helps: a window, a road line, a moon, falling
  rain as short strokes. Keep it under 20% of the frame.
- Finish every frame with `api.vignette(ctx, 0.45)` and `api.grain(ctx, t, 0.07)`.

## Type

- Captions: Fraunces 700, 92-120 px, centred, max 3 lines, at the vertical centre of the
  safe area, colour `#fff8ec` with a soft shadow `api.shadow(ctx, 'rgba(0,0,0,0.6)', 30, 0, 8)`.
- Show 3-6 words at a time (split each beat's text into chunks). The word being spoken is
  full white and 6% larger; words already spoken stay at 70% alpha; words to come at 25%.
- The hook and the last line may use Anton at 200 px for contrast.

## Motion

- Chunks swap with a 0.18 s cross-fade and a 30 px rise.
- The backdrop never stops: shapes drift on `api.noise(i, t * 0.05)`; a slow push-in
  (scale 1 -> 1.08 over the whole short).
- On the `turn` beat, a flash: white at 30% alpha decaying over 0.4 s.

## For the script

Write `voice` as spoken story sentences and copy the same words to `screen` (this style
shows the narration itself). Use short sentences. End on a line that reframes the opening.
