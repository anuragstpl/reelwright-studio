---
name: style-cartoon-story
description: Animated cartoon scenes - a drawn character who walks, bends, blinks and reacts in a layered landscape, with captions underneath. Use for fables, bedtime and moral stories, kids content, mascots and any story led by a character rather than by text.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Cartoon story
---

# Cartoon story

The character carries the story. Text only repeats what the picture already shows, so
every beat needs an action you can draw: walks in, picks up, waits, gives up, is surprised.

## Look

- A layered landscape: sky gradient, sun or moon, drifting clouds, two rows of hills, the
  ground, a few blades of grass. Far layers move less than near ones when the camera pans.
- Flat bright colours and round shapes, no outlines. A soft ellipse of shadow under every
  character and prop keeps them on the ground.
- One character about 480 px tall: round head, hair shape, two oval eyes, one line for the
  mouth, a rounded block for the body, thick round-capped lines for arms and legs.

## Build the character as a function

Write `figure(ctx, api, x, y, o)` with the feet at `x, y` and options for `walk` (phase),
`stride` (0 standing, 1 walking), `arm`, `bend`, `look`, `blink`, `sad`. Then:

- Walk: `walk = x / 40` so the feet match the ground. Legs swing with `sin(walk)` in
  opposite directions, the body bobs with `abs(sin(walk))`, arms swing against the legs.
- Blink: close the eyes for 0.12 s every 2 to 3 s. Change the mouth arc to change the mood.
- Bend, wave, point: rotate the torso or one arm with an eased 0..1 value.

## Motion

- Ease every start and stop. Hold a pose for at least 0.4 s before the next one.
- Let time pass on screen: the sun sets, the moon rises, a plant grows, a queue shortens.
- One moving thing at a time is enough. If the character acts, the world waits.

## For the script

One beat per action, 2.5-4 s each, 15-25 s in all. `voiceover` is the narrator's line and
appears as the caption (`api.caption`, low in the safe area). In `visual` write what the
character does and what changes in the scene. End on a picture that makes the point
without words, then one short line of text.
