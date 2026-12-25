---
name: style-chat-story
description: A story told as a message thread - bubbles appear one by one with a typing indicator, like reading someone's phone. Use for dialogue, drama, jokes, customer stories and "texts from..." formats.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Chat story
---

# Chat story

People read other people's messages to the end. The whole short is one conversation on one
screen; the story is in what is said and in the pauses before a reply.

## Look

- One tall rounded card (radius 54) inside the safe area is the phone screen: white, on a
  dark blurred-colour background such as `#1b2140` to `#0d1024`.
- A header strip with a round avatar, the other person's name and a status line.
- Incoming bubbles sit left in light grey `#eceef3` with near-black text; the viewer's own
  sit right in one strong colour (`#2f6bff`, `#25a55f` or `#7048e8`) with white text.
  Radius 38, padding 34 x 26, bubbles at most 72% of the card width.
- Draw a generic chat screen. Do not copy the look, icons or name of a real messaging app.

## Type

- Messages: Archivo 500, 46-52 px, line height 1.22. Keep each message under 12 words.
- A short title above the card in Anton 70-80 px, in one accent colour.

## Motion

- Before every incoming message show a typing bubble with three bobbing dots for 0.8-1.2 s.
  Longer pauses before the important lines.
- A bubble pops from its corner with `ease.outBack` over 0.3 s.
- Lay the thread out from the top every frame and slide it up by the overflow, so older
  messages leave through the top as new ones arrive. Clip to the card.
- End on the punchline and hold it for at least 2 s.

## For the script

One beat per message. `screen` is the exact message text; start it with `THEM:` or `ME:`
so the scene knows the side. `voice` is the line as it would be read out. 6 to 10 messages,
alternating sides, with the turn of the story in the last third.
