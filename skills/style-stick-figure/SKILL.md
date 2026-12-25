---
name: style-stick-figure
description: Stick figure animation - black line figures on paper that run, push, fall and think, with almost no text. Use for gags, relatable moments, "how it feels" jokes, simple explanations and fight or chase scenes.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Stick figure
---

# Stick figure

Nothing to look at except the movement, so the movement has to be good. Poses are the
whole craft: each one should read as a silhouette before it moves on.

## Look

- Off-white paper (`#fbfaf5`) with faint ruled lines. Ink `#1c1c1c`, 16 px, round caps.
  One accent, red `#e03131`, for marks, signs and the final underline.
- The figure: a head circle 40 px in radius, a 132 px torso, arms of two 64 px segments
  and legs of two 82 px segments. Props are flat outlined shapes with at most one fill colour.

## Build the figure from joint angles

A pose is an object of angles in radians, measured from straight down, positive toward +x:
`{ lean, hipL, kneeL, hipR, kneeR, shL, elL, shR, elR }`. Draw each limb as two segments
(`hip`, then `hip - knee`; `shoulder`, then `shoulder + elbow`), and set the hip height
from the longer leg so a foot always touches the ground.

- Keep named poses (`stand`, `push`, `slump`, `think`, `pull`, `sit`) and move between
  them with `blend(a, b, eased)`, which interpolates every angle.
- Cycles are functions of a phase: run = lean 0.24, hips `sin(ph) * 0.95`, knee bent while
  that leg swings forward, elbows fixed at 1.2. Walk = the same with half the swing.
- Tie the phase to distance (`x / 42`) so feet do not slide.

## Motion

- Anticipate and overshoot: lean back before a push, blend with `ease.outCubic`.
- Effort shows in small repeats: slipping feet, a shaking door, three lines by the head.
- Use `?` and `!` above the head instead of dialogue. Clip the figure when it goes indoors.

## For the script

Three to five beats: set-up, struggle, pause, idea, pay-off. `screen` is usually empty
except for a title and the last line. Put the action in `visual` as verbs in order. The
last line is three words at most, hand-written (`api.FONTS.hand`), underlined in red.
