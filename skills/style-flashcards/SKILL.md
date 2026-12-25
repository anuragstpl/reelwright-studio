---
name: style-flashcards
description: Study cards that flip - a word or question on the front, then the meaning, an example and its translation on the back. Use for vocabulary, language learning, definitions, exam revision, formulas and "word of the day".
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Flashcards
---

# Flashcards

One card, one idea. The flip gives the viewer a second to answer in their head first,
which is why flashcards work.

## Look

- A calm single-hue background (deep teal `#0f766e` to `#0b3f3b`) with slow thin rings.
- A large cream card with 48 px corners and a soft shadow, two more cards peeking out
  underneath. One accent (`#f59f00`) for the small tab on the card and the progress marks.
- Front: the word, huge and centred, with how to say it underneath in a mono face.
- Back: the word small in the accent colour, the meaning, a rule, then an example sentence
  in italic serif with its translation below.

## Type

- Word: Archivo 900, 130-150 px, one line. Meaning: Archivo 800, 62-68 px, three lines.
- Example: Fraunces italic 54 px. Translation: Archivo 500, 42 px at 65%.

## Motion

- The card slides in from the right with a slight tilt. After about 2 s it flips: scale x
  follows `abs(cos)` over 0.6 s and the content swaps at the half-way point.
- Hold the back for 2.5 s, then the card leaves to the left and the next arrives.
- Three short bars under the card show which card this is.

## For the script

A hook, one beat per card (4.5-6 s) and a sign-off with a small task. In `screen` write
`word | how to say it | meaning`. Put the example and its translation in `visual`. Check
spelling, accents and meaning in a dictionary; for scripts other than Latin choose a font
that has the letters (`api.FONTS.devanagari` for Hindi).
