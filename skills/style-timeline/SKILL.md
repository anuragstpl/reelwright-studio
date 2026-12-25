---
name: style-timeline
description: Events along a line with big dates - the view travels from one stop to the next. Use for history, "how we got here", the story of an invention, a company or a life, and day-in-the-life schedules.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Timeline
---

# Timeline

A date is a promise of a story. One line runs through the frame and the view moves along
it, so the viewer always knows where they are and how far there is to go.

## Look

- Dark, calm ground (`#0d1b2a` to `#10243a`) with one warm accent for the line and the
  current date (`#f4a259`) and a dimmed blue-grey for the stops that are not in focus.
- A vertical line on the left of the safe area with small ticks; each stop is a dot on it.
- The stop in focus sits in the upper third: the date huge, a title under it, one sentence,
  and one simple drawn object at the right. The stops before and after stay visible, dimmed.
- A thin segmented bar at the top shows how many stops there are and which one is on.

## Type

- Date: Anton, 250 px in focus, 150 px out of focus.
- Title: Archivo 900, 70-78 px. Sentence: Fraunces 400, 48-52 px, line height 1.22.

## Motion

- Compute one position along the line from `t` and place every stop from it. Travel between
  stops with `ease.inOutCubic` over 0.9 s; never cut.
- The title and sentence fade in after the view arrives; the object pops with
  `ease.outBack` and keeps one small idle movement.
- Hold each stop for at least 2.5 s. End on the latest date.

## For the script

A title beat, then one beat per stop, 3-4 s each, four to six stops. `screen` is
`DATE | TITLE`; the sentence goes in `voice`. Use dates you are sure of and say "around"
when the date is debated.
