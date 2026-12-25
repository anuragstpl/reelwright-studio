---
name: style-podcast-clip
description: A voice with a face to it - speaker card, moving waveform and large captions that light up word by word. Use for podcast and interview clips, voice notes, audiograms, speeches and any short led by a voice-over.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Podcast clip
---

# Podcast clip

The sound is the content. The picture only has to say who is speaking, show that sound is
playing, and put every word on screen for people watching muted.

## Look

- Near-black background (`#14131a`) with one warm glow behind the speaker. One accent
  colour, for example coral `#ff7a59`.
- Top: a pill with the show name and episode. Then the speaker: a round avatar (initials
  on a gradient, or their picture with `api.cover`) inside a ring that pulses while they
  speak, with the name and a one-word role under it.
- Middle: 40-48 rounded bars as a waveform. Bars before the playhead take the accent colour.
- Bottom: a thin progress line, the timecode on the left and a note on the right.

## Type

- Captions: Archivo 900, 80-90 px, centred, at most four lines and seven words on screen.
- Name: Archivo 800, 60 px. Role and notes: Archivo 500, 32-40 px at 60% white.

## Motion

- Drive the bars with `api.noise(i, t)` so every frame is repeatable; scale them down to a
  flat line in the gaps between sentences.
- Words not yet said sit at 28% opacity and switch to full white as they are spoken.
- No cuts and no moving background. The eye should rest on the captions.

## For the script

One beat per sentence, timed to the voice. `voiceover` and `screen` carry the same words.
Make the voice-over first in the Sound tab, so the beats take the length of the real
speech, then build the scene. Close on a line that says where the full episode is.
