---
name: style-news-flash
description: Broadcast news look - breaking banner, lower thirds, ticker, headline cards and a "live" bug. Use for announcements, updates, tech and business news, or parody news bulletins.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: News flash
---

# News flash

Borrow the grammar of a TV bulletin: banner, headline, facts in lower thirds, ticker.
It reads as urgent and organised.

## Look

- Base: deep navy `#0a1630` with a slow world-map-like pattern of dots or diagonal light
  sweeps at 6% alpha. Brand colour: signal red `#e4002b`. Text white `#ffffff`, secondary
  `#b8c4d9`, highlight yellow `#ffd400`.
- Furniture, all inside the safe area:
  - Top-left bug: a red rounded box with a white dot that blinks once a second and the
    word "UPDATE" (do not write "LIVE" or "BREAKING" unless the brief says so).
  - Headline card in the middle: white panel, 24 px radius, navy text, red 14 px bar on
    its left edge.
  - Lower third: a red bar (the label, e.g. "WHAT CHANGED") stacked on a white bar (the fact).
  - Ticker: a navy strip above the bottom safe edge with text scrolling right to left at
    220 px/s: `x = startX - 220 * t`, repeated so it never runs out.

## Type

- Headlines: Archivo 900 at condensed feel - upper case, 96-124 px, line height 1.0.
- Lower-third fact: Archivo 700, 56 px. Label: Archivo 800, 36 px, letter spacing 3 px.
- Times, figures, places: JetBrains Mono 600.

## Motion

- Everything enters with slides and wipes on straight lines, 0.25-0.35 s, `ease.outCubic`.
  No bounces.
- Headline card: the red bar draws top to bottom first, then the panel wipes out from it.
- Lower thirds replace each other by sliding down behind the ticker and up again with
  new text.
- A white flash of 2 frames marks each new headline.

## For the script

Hook = the headline in 6 words. Then: what happened, why it matters, what happens next.
Put a 2-4 word label for each beat in `visual` ("label: WHY IT MATTERS"). Report only
what the brief states; do not add dates, names or figures.
