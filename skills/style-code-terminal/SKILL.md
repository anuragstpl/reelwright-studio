---
name: style-code-terminal
description: A terminal or editor window that types commands and prints their output, with captions that say what happened. Use for developer tips, command-line tricks, tool demos, code explanations and release notes.
license: MIT
metadata:
  studio-kind: style
  studio-engine: canvas
  studio-title: Code terminal
---

# Code terminal

Developers trust what they can read. Show the real command, the real output, and mark the
one part the short is about.

## Look

- Dark blue-black ground with a soft glow behind one window. The window is `#0f1722` with
  a title bar, three dots and the folder name; radius 28, a deep shadow.
- Text colours: foreground `#d7e0ee`, dim `#6f7f97`, prompt and success green `#7ee787`,
  highlight yellow `#f2cc60`, error red `#ff7b72`, links blue `#79c0ff`.
- A headline above the window, a one-line key under it for the flag or function that
  matters, and captions in the lower safe area.

## Type

- Code: JetBrains Mono 500, 40-46 px, 64 px rows. Keep every line under 34 characters so
  nothing is cut; break long commands with a trailing backslash.
- Headline and payoff: Anton 90-120 px. Captions: Archivo, 52-56 px.

## Motion

- Commands are typed at 14-18 characters a second from `t` (`floor((t - start) * cps)`),
  with a block cursor that blinks once the line is complete. Output lines appear whole,
  0.2 s apart.
- A yellow marker sweeps behind the important part of a command right after it is typed.
- Leave each result on screen for at least 1.5 s before the next command.
- Use `api.caption` for the narration, timed to the beats.

## For the script

A hook naming the problem, two to four command beats and a payoff. `screen` is the exact
command; put the expected output in `visual`, line by line. Only use commands, flags and
output you are sure of: someone will pause the video and type it.
