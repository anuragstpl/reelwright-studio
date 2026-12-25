---
name: style-myth-or-fact
description: Claims put on trial - a statement on a card, a pause, then a MYTH or FACT stamp and the reason. Use for myth busting, "true or false", common mistakes, health, money and history misconceptions.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Myth or fact
---

# Myth or fact

The viewer guesses before the stamp lands. The pause is the hook; the reason is what they
share afterwards.

## Look

- A dark indigo field (`#232042` to `#12101f`) with faint diagonal stripes and grain.
- One cream card (`#f6efe1`), tilted one degree, with the claim in heavy black type and a
  large pale opening quote mark in its corner.
- The stamp: a double-bordered rounded box, rotated about -12 degrees, red `#e03131` for
  MYTH and green `#2f9e44` for FACT, overlapping the card's lower right corner.

## Type

- Claim: Archivo 900, 80-92 px, at most four lines. Stamp: Anton 130 px, letter-spaced.
- Reason: Archivo 600, 54-60 px, white, at most four lines under the card.
- Counter above the card: "CLAIM 1 OF 3", Archivo 800, 44 px, letter-spaced.

## Motion

- The card pops in with a small overshoot. Three dots pulse under it for about 2 s.
- The stamp drops from 2.6x scale to 1x in 0.2 s and the card shakes for 0.35 s.
- The reason fades in 0.3 s after the stamp, under a short bar in the stamp's colour.
- Never show the stamp colour, or hint at the verdict, before it lands.

## For the script

A hook under 2 s, then one beat per claim (4.5-6 s each), and a sign-off question. In
`screen` write the claim, then ` | MYTH` or ` | FACT`. Put the reason in `visual`: one or two
plain sentences. State claims the way people really say them, and check each verdict
against a source you would be happy to name. Mix in at least one FACT so the answer is
never predictable.
