---
name: style-ranking-bars
description: A ranked bar chart that builds from last place to first - bars grow, numbers count up, the winner lands last. Use for top-5 and top-10 lists with numbers, records, comparisons of size, speed, price or popularity.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Ranking bars
---

# Ranking bars

A ranking is watched to the end to see first place. Reveal from the bottom of the table and
let the bars show how big the gaps are.

## Look

- Dark ground with a quiet texture (stars, dots or a grid). One colour per row, all from
  one family, bright enough to read against the ground.
- Horizontal bars in rows of about 190 px: the rank as a big numeral on the left, the name
  above the bar, the value right-aligned above the bar's track. First place is the top row.
- Bars start at zero and share one scale. Do not cut the axis to exaggerate a difference.
- A small header with the title and the unit of the numbers.

## Type

- Rank: Anton 110-130 px. Name: Archivo 900, 46-52 px, upper case.
- Value: JetBrains Mono 700, 42-46 px, with thousands separators and the unit.
- Hook and payoff: Anton 80-190 px.

## Motion

- Rows arrive from last place to first, 2.2-2.6 s apart. Each slides in from the right,
  then its bar grows with `ease.outCubic` over about 1 s while the number counts up to the
  same progress.
- A small object for the item can ride on the end of its bar.
- After first place lands, dim the middle rows and show one comparison the viewer can
  picture ("11 Earths fit across Jupiter").

## For the script

A hook, one beat per row from last to first, and a payoff. `screen` is
`RANK | NAME | VALUE UNIT`. Say where the numbers come from in the notes, and use one
source for the whole table so the rows can be compared.
