---
name: style-product-promo
description: A product or app advert - a phone frame that carries screenshots, one selling point at a time and a clear call to action. Use for app launches, feature announcements, store listings and offers.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Product promo
---

# Product promo

An advert has one job: say what the thing does and what to do next. Lead with the problem,
show the product working, end on the button.

## Look

- A bold two-colour gradient in the product's colours with slow rays or shapes behind.
- A phone frame (about 500 x 1000 px, radius 70, dark bezel) in the middle of the safe
  area, slightly tilted. Inside it: the user's screenshots when the project has pictures
  (`api.img` and `api.cover`, clipped to the screen), otherwise a simple drawn screen
  that shows the main action.
- One selling point at a time on a dark card under or beside the phone: a numbered dot, a
  three-word title and one line.
- The last card is the call to action: the offer in one line and a pill button.

## Type

- Product name: Fredoka 700 or Archivo 900, 96-110 px, at the top of the safe area.
- Hook: Anton 150-180 px. Point title: 62-70 px. Line: Archivo 500, 42-46 px.
- Button: Archivo 900, 54-60 px, upper case.

## Motion

- The phone rises in with `ease.outBack` and keeps a slow sway of under one degree.
- What happens on the screen matches the point being made: tick the task, open the chart,
  send the message. Change screenshots on the beat.
- Point cards slide in from the side and leave before the next one.
- For the call to action the phone shrinks and centres; the button pulses gently.

## For the script

A hook that names the problem in the viewer's words, three selling points of 2.5-3.5 s
each, and the call to action. `screen` is the point's title; `visual` says what the phone
shows. Name pictures `screen-1.png`, `screen-2.png` ... to have them used in order. Only
claim what the product does.
