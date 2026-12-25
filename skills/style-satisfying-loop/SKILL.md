---
name: style-satisfying-loop
description: Simulation shorts - balls, rings, pendulums and patterns that follow simple rules while a counter runs, with one line of text. Use for "oddly satisfying" loops, physics toys, counting challenges and visual backdrops for a voice-over.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Satisfying loop
---

# Satisfying loop

A rule, and what happens when it runs. People watch to see the pattern fill in, so state
the rule in one line and then keep out of the way.

## Look

- Near-black indigo background with one soft glow behind the stage. Saturated colours
  from a fixed list of eight hues; white is reserved for the object the rule is about.
- Shapes glow (`api.shadow(ctx, color, 26)`) and leave short trails: the last twelve
  positions drawn smaller and fainter.
- The boundary flashes toward white where it is hit, and a thin ring expands from the spot.

## Work the whole run out first

`render` must give the same picture for the same time, so never step a simulation inside
it. In `setup`, run the simulation from start to finish at a fixed step (120 per second)
and store every position in a `Float32Array`. In `render`, read the frame for `t`.

- Bounce inside a circle: if the distance from the centre is more than the ring radius
  minus the ball radius, reflect the velocity about the normal and put the ball back on
  the ring.
- Record each hit (frame, place, which ball) for the flashes and for any rule that adds
  or changes something on a hit. Cap the number of objects.

## Type

- The rule: Archivo 800, 62 px, two lines at the top. The counter: Anton 190 px under the
  stage, with its unit beside it at 60% white.

## For the script

Three beats: the rule, the run, a question. `screen` holds the rule and the closing
question. In `visual` write the rule exactly ("each time the white ball lands, add one")
and the limit. These work well with music or a calm voice-over instead of captions.
