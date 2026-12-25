---
name: style-photo-story
description: Picture-led story built from the images you add to the project - slow pans and zooms, layered frames, captions and labels. Use when you have illustrations, photos, screenshots or product shots and want them to carry the short.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Photo story
---

# Photo story

The user's own images carry the short. The composition's job is to give each picture
movement, a clear moment on screen, and words that fit over it.

## Using the images

- Use only the image names listed in the request, in an order that follows the script.
  If there are fewer images than beats, reuse an image with a different crop
  (`px`, `py`, `zoom`) rather than leaving a beat without a picture.
- If no images are listed, say so in a comment at the top of the file and draw simple
  framed placeholders (a rounded panel with the beat number) so the timing can still be
  reviewed.
- Always check the result of `api.cover(...)`: it returns `false` when an image is
  missing, and a placeholder panel should be drawn instead.

## Look

- Full-bleed mode: the image covers the whole frame (`api.cover(ctx, pic, 0, 0, W, H, ...)`)
  and a gradient from transparent to `rgba(0,0,0,0.75)` covers the bottom 45% so captions read.
- Card mode (for diagrams, screenshots, square images): a blurred, darkened copy of the
  image fills the background (`ctx.filter = 'blur(40px) brightness(0.5)'`, then reset the
  filter to `'none'`), and the image sits on top in a rounded card (radius 36) with a soft
  shadow, 86% of the safe width.
- Choose the mode per image; alternate when it helps the rhythm.

## Motion

- Every picture moves for its whole time on screen: zoom 1.00 -> 1.12 or pan 6-10% of its
  width, linear in time (no easing, so it never seems to stop).
  `const k = api.prog(t, beat.start, beat.end - beat.start); zoom = 1 + 0.12 * k;`
  Alternate direction: push in, pull out, pan left, pan right.
- Transitions, 0.35 s: cross-fade, or the next picture slides in from the side with a
  thin white edge. One type per short.
- Cards in card mode tilt 1-2 degrees and settle.

## Type

- Captions through `api.caption` with `bg: 'rgba(0,0,0,0.6)'`, or a title per beat in
  Archivo 800, 80-100 px, white with `api.shadow(ctx, 'rgba(0,0,0,0.7)', 24, 0, 6)`,
  bottom-left of the safe area.
- Year or place tags: JetBrains Mono 600, 40 px, in a pill at the top-left of the safe area.

## For the script

In `visual`, name which listed image the beat uses and where to look in it
("icebox.png, start on the top shelf and drift down").
