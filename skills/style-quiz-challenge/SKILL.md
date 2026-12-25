---
name: style-quiz-challenge
description: Quiz and guessing games - a question, answer options, a countdown ring and a reveal with the fact behind it. Use for trivia, "true or false", "guess the...", riddles and classroom recaps.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Quiz challenge
---

# Quiz challenge

The viewer plays along, so they wait for the answer. Give them time to think, show the
clock, then pay the answer off with one fact they can repeat.

## Look

- A saturated two-colour gradient (`#3a1c8f` to `#16104a`, or teal, or magenta) with soft
  drifting dots. One gold accent `#ffd43b`, green `#3ddc84` for right, red `#ff5d73` for
  the clock running out.
- Top row: "QUESTION 1 OF 3" on the left, a timer ring on the right with the seconds inside.
- Four option cards stacked, each 124 px tall with a lettered square (A B C D) at its left.
  For true or false use two wide cards.

## Type

- Question: Archivo 900, 76-90 px, centred, at most four lines.
- Options: Archivo 800, 56-62 px. Fact: Archivo 600, 48-52 px, three lines at most.
- Hook and sign-off: Anton 150-190 px in gold.

## Motion

- The question card slides in from the right; words rise in one after another.
- Options pop in with a 0.1 s stagger, then the ring empties over 3 to 5 s. In the last
  third the ring turns red.
- Reveal: the right card turns green, grows 4% and draws a tick; the others fade to 40%.
  The fact fades in under the cards 0.3 s later.
- Never show the answer before the ring is empty.

## For the script

A hook under 2 s, then one beat per question (6-8 s each) and a sign-off that asks for the
score. In `screen` write the question, then the options separated by ` | `, and mark the
right one with `*`. Put the fact in `visual`. Check every answer: a wrong fact ends a quiz channel.
