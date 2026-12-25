---
name: style-kinetic-type
description: Bold kinetic typography - the words are the picture. Huge condensed type that slams, stacks and swaps on the beat over flat colour. Use for opinions, punchy facts, hooks and anything driven by narration.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Kinetic type
---

# Kinetic type

The screen is a poster that keeps rewriting itself. No illustration, no decoration that is
not type or a plain shape.

## Look

- Two colours and one accent for the whole short. Pick one pair and keep it:
  ink `#0b0b0d` on paper `#f4efe6` with accent `#ff4d2e`; or paper on ink with accent `#d7ff3e`;
  or `#101828` / `#fdf6e3` / `#ff8a1f`.
- Every beat fills the frame with a flat field of one of those colours. Change the field
  colour on beat changes so each cut is felt (ink, paper, accent, ink...).
- Shapes allowed: full-width bars, a circle, an underline, a highlight box behind one word.

## Type

- Headlines: `api.FONTS.impact` (Anton), upper case, 180-320 px, line height 0.95.
  Let `shrink` do the fitting but give each line 1-3 words so it stays huge.
- One word per beat gets the accent colour or a highlight box. That word is the point of the beat.
- Small supporting lines: Archivo 800, 44-56 px, letter spacing 2-4 px, upper case.

## Motion

- Words arrive one at a time, 60-90 ms apart, with `ease.outBack` or `spring(k, 0.5)`:
  scale 0.7 -> 1 and 60-120 px of travel. Nothing fades in slowly.
- Beat changes are hard cuts or a full-frame wipe (a bar that sweeps across in 0.25 s and
  reveals the next field colour).
- While a line holds, keep it alive: a 1-2 px drift from `api.noise`, an underline that
  draws itself, the accent box scaling 1 -> 1.04 -> 1.
- The last 0.2 s of a beat: the block squashes or slides out fast (`ease.inCubic`).

## Layout

- Left-aligned stacks at `safe.x` read faster than centred ones; centre only single words.
- Vertically, place the stack in the middle third of the safe area. Never put type in the
  bottom 400 px.

## For the script

Write `screen` as 2-5 word fragments that land on the stressed words of the narration.
Short beats: 1.2-2.5 s each.
