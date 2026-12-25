---
name: style-how-to-steps
description: Step-by-step instructions with a tracker that fills as the steps are done and one object that changes with every step. Use for recipes, tutorials, fixes, routines, checklists and "how to" shorts.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Step by step
---

# Step by step

People save a how-to when they can see the whole of it. Show how many steps there are from
the first second and let one object carry the result from step to step.

## Look

- A light, fresh ground (`#f3f7ec`, `#fff7ed` or `#eef6ff`) with one strong colour for
  progress and ticks, and near-black ink.
- Top: a tracker of numbered circles joined by a line. Done steps are filled with a tick,
  the current one pulses, the rest are outlines.
- Middle: the thing being made or fixed, drawn with flat shapes and a thick outline. It
  changes with each step and never leaves the frame.
- Bottom of the safe area: a card with a "STEP 2" chip, the instruction and a short note.

## Type

- Instruction: Fredoka 700, 62-70 px, sentence case, two lines at most.
- Note: Archivo 500, 42-46 px, muted. Chip: Archivo 900, 34 px, upper case.
- Title and the final line: Anton 120-150 px.

## Motion

- The tracker line fills towards the next circle as the step changes.
- Each step animates its own change in the object (pour, stir, fold, tighten) over 1-1.5 s,
  then settles. Compute fills and positions from `t`; nothing accumulates.
- Cards swap with a short rise and fade. End with the finished result and one line.

## For the script

A title beat with the number of steps, one beat per step of 3-3.5 s, and a finish. `screen`
is the instruction as you would say it to a friend ("Cover with milk"). Put amounts and
timings in the instruction, the reason in `visual`.
