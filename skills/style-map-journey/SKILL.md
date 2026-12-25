---
name: style-map-journey
description: Travel routes and anything that moves across a map - a route line that draws itself between pins, with a card for each stop. Use for itineraries, road trips, "48 hours in...", delivery and migration routes, and history told by place.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Map journey
---

# Map journey

The map answers "where" so the words do not have to. One stop at a time, and the route
shows how far along we are.

## Look

- A flat, stylised map: deep sea blue (`#0b4f6c`), pale sand land (`#f2e3bc`) with a
  lighter shallow-water rim, soft green hills. No labels on the map itself.
- The route: a dotted line in one hot colour (`#e8553d`), 12 px, curved between stops.
- Pins: teardrops with a white centre. The current pin is the route colour and 20% larger;
  earlier ones are dark.
- Lower third: a cream card with a tag ("DAY 1"), the stop number, the place name and one line.

## Type

- Title: Anton 92 px, one line. Place name: Archivo 900, 84 px. Line: Archivo 500, 46 px.

## Motion

- The land grows in during the first second. Each leg draws over about 1.6 s with an
  ease in and out, led by a small white dot; the pin pops in as the line arrives.
- The card slides up 80 px as each stop starts. Small wave marks drift in the sea.
- Keep the whole route in frame. Do not pan or zoom unless the trip is too long to read.

## For the script

A hook under 2 s, one beat per stop (3-4 s), and a sign-off worth saving. In `screen` write
the tag, the place and one line separated by ` | `. In `visual` say roughly where the stop
sits (north coast, inland, far east) so the pins land in sensible places. Draw the map
shape simply and say so if it is not to scale; never invent distances or travel times.
