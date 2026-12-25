---
name: style-avatar-story
description: Story shorts in the look of blocky avatar games - block-built players with name tags and chat bubbles on an obstacle course, a narrator, and a camera that follows the action. Use for obby and roleplay style stories, "new player versus pro" tales, gaming morals and kids stories told with game characters.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Blocky avatar story
---

# Blocky avatar story

A story acted out by players inside a blocky game world, with a narrator over the top.
The viewer should feel they are watching a clip from a game, so everything on screen is
either a block, a player or a piece of game interface.

## Look

- Bright sky gradient, square clouds, a few pale blocks floating far away. A course of
  chunky coloured platforms over a band of glowing lava. A checkered arch at the finish.
- Every solid thing is a `prism`: a flat shape with its top and right sides drawn 16 px
  back and 12 px up, the top 24% lighter and the side 30% darker.
- Players are six blocks: two legs, a torso, two arms with sleeves, a rounded head with a
  slab of hair, two tall dark eyes and a simple mouth. Each has a name tag above the head
  and, when speaking, a white chat bubble with a small tail.
- Game interface is small and flat: a stage counter top left, nothing else.
- Use your own players and colours. Do not copy the avatars, faces, logos or interface of
  a real game.

## Keep the story in one table

Put everything a person would edit in one `STORY` object at the top of the file: title,
ending lines, the narrator's lines, the cast (name, colours, start position) and, for each
player, lists of `moves` (walk, jump, sink, warp, face), `emotes` (wave, laugh, cheer,
dizzy) and `says`. Add the platforms and the camera keys to the same object.

Count time in beats, not seconds: `2.5` is half-way through the third beat. Read the beat
boundaries from `api.beats` in `setup` and convert with a small `T(v)` function. Give
`duration` as a function of the beats. Then a voice-over that lengthens a beat slows the
action in that beat, and the picture never runs ahead of the voice.

## Motion

- Walk: legs and arms swing with `sin(x / 34)`, opposite to each other.
- Jump: move along x, add `sin(k * PI) * 150` of height, raise both arms at the top.
- Fall: a jump whose target is below the lava, then a burst of yellow squares; the player
  comes back with a pop at the start.
- Emotes are small loops: a wave is one arm, a laugh is a quick bob, a cheer is a jump
  with both arms up, dizzy is crosses for eyes and a wobble.
- The camera eases between keys and always shows the player the narrator is talking about.

## For the script

Five or six beats, one or two sentences each, 22-30 s in all. `voice` is the narrator and
becomes the caption; keep each line short enough to say in the beat. Put what the players
do in `visual`, and their few words of chat in `screen`. Make the voice-over before the
scene is built. End on a line that fits on two rows of big type.
