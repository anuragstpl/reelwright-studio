---
name: style-versus
description: Two things compared head to head on a split screen - rounds, a point per round and a verdict. Use for "this or that", product comparisons, then and now, myth against fact, and pros and cons.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Versus
---

# Versus

A comparison is a small match. Each round has one test and one winner, the score is always
on screen, and the verdict comes last.

## Look

- The frame is split down the middle. Each side has its own background and ink, far apart
  in hue and value, e.g. paper `#f4ead6` against navy `#12305c`.
- Top of each half: the contender's name and its running score. A round black "VS" badge
  sits on the split line.
- Each round is a band: the test on a black pill centred on the split, one short line per
  side under it, and a "+1 POINT" chip on the side that wins.
- Keep each half's text inside its own half of the safe area; the right half is narrower
  because of the platform buttons.

## Type

- Names and score: Anton, 70-80 px and 150-180 px.
- Test: Archivo 800, 34-38 px, upper case, letter spacing 2. Lines: Archivo 600-800, 44-48 px.
- Verdict: Anton 120-190 px on a black card over both halves.

## Motion

- The halves slide in from the sides, names drop in, the badge pops with `ease.outBack`.
- Per round: pill, lines 0.35 s later, the decision 1.1 s after the pill. The losing line
  fades to 45% and the winning score bumps.
- Rounds stay on screen as a growing table. Before the verdict they fade out together.

## For the script

A hook, three to five rounds of 2.5-3 s, then the verdict. In `screen` write
`TEST | left line | right line | L` (or `R` for the winner). Keep the lines to four words.
Be fair: a comparison where one side wins every round is an advert, not a match.
