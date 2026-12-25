---
name: style-pixel-arcade
description: Retro pixel-art game look - a side-scrolling level on a coarse pixel grid with a running hero, hurdles, coins, a score and a boss. Use for gaming humour, a day or a project told as a level, challenges, streak and progress updates.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Pixel arcade
---

# Pixel arcade

An 8-bit game the viewer watches being played. The joke is in what the hurdles and the
boss are called.

## The grid

- One pixel is `P = 20` real pixels. Snap every position: `Math.round(v / P) * P`.
- Sprites are arrays of strings, one character per pixel, `.` for empty, looked up in a
  small palette: `k` ink `#1a1c2c`, `r` red, `s` skin, `w` white, `b` blue, `y` gold,
  `p` purple, `g` green. Draw them with `fillRect`, never with smoothing or gradients.
- No rounded corners, no shadows, no opacity fades. To make something appear, blink it.

## Look

- Sky in three flat bands, a square sun, white block clouds, stepped hills in one blue,
  a green strip of grass over brown earth with a dotted pattern.
- Hero: 10 by 12 pixels, two running frames swapped ten times a second, one jump frame.
- Text in JetBrains Mono 800 with a thick ink stroke. Score top left, three hearts top right.

## Motion

- The hero stays at one x; the world scrolls under it at a fixed speed. Clouds move at
  12% of that speed and hills at 30%.
- Place each hurdle at the world position the hero reaches at its time, and start a jump
  half a second before: `sin(k * PI) * 340` over one second.
- Coins flip by squeezing their width through 1, 0.6, 0.2, 0.6. Collected coins become a
  rising "+100". The boss drops from the top right and the screen shakes when it lands.

## For the script

Hook card ("LEVEL 1"), the run, the boss, a cliffhanger. In `screen` list the hurdle and
coin labels in order, separated by ` | `. Three hurdles and three coins fit in ten seconds.
End on "TO BE CONTINUED" and a blinking line. Draw your own sprites; do not reproduce
characters from real games.
