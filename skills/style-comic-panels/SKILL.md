---
name: style-comic-panels
description: A story told as a comic page - panels that pop in one by one with flat colour, halftone dots, thick outlines, speech bubbles and a sound effect. Use for jokes, office and relatable moments, mini stories, dialogues and customer stories.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Comic panels
---

# Comic panels

A comic gives a story in four pictures. Each panel is one moment; the gap between panels
is where the joke happens.

## Look

- Cream page (`#f8f1e4`). Three to five panels inside the safe area with 2-3% gutters, each
  with a 10 px black border, a hard offset shadow, a flat bright fill (yellow `#ffd43b`,
  blue `#4dabf7`, coral `#ff8787`, mint `#b2f2bb`) and halftone dots that grow toward the bottom.
- Characters are simple: round head, dot eyes, one line for the mouth, a block of colour
  for the shirt, 8 px black outlines. Change only the eyes and mouth to change the mood.
- Speech bubbles: white, rounded, with a tail aimed at the speaker's head. Caption boxes:
  pale yellow rectangles in a panel's top left corner. One starburst sound effect per page.

## Type

- Bubbles: Fredoka 700, 44-48 px, at most three lines and ten words.
- Caption boxes: Archivo 800, 34 px. Sound effect: Anton in red inside the burst.

## Motion

- Panels pop in one at a time, 3-4 s apart, scaling from 60% with a small overshoot and a
  degree of tilt. Earlier panels stay on the page.
- Inside a panel the bubble appears 0.6-0.9 s after the drawing. One thing may move
  (a shake, a blink, a drop of sweat). Nothing else.

## For the script

One beat per panel. In `screen` write the caption box text, then the bubble, separated by
` | `. In `visual` describe the drawing: who is in it, their mood, the one prop that matters.
Write the last panel first; it is the punchline.
