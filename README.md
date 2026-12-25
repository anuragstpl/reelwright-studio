# Reelwright Studio

Write the brief. Claude makes the short.

A desktop studio, written in Rust, for making vertical shorts with Claude and skills: the
script, an animated scene, a voice-over and the MP4, with posting to YouTube, TikTok and
Instagram. It runs on your own computer, with your own keys.

**[See the page and the demo videos](https://anuragstpl.github.io/reelwright-studio/)**

| Built by Claude from a one-line brief | A bundled sample, spoken by a Windows voice |
| :---: | :---: |
| ![Grandma's Golden Secret](docs/media/grandmas-golden-secret.gif) | ![The new player](docs/media/the-new-player.gif) |
| [Watch it with sound](https://anuragstpl.github.io/reelwright-studio/#made) | [Watch it with sound](https://anuragstpl.github.io/reelwright-studio/#made) |

"Reelwright" is a working name. It appears in `src-tauri/tauri.conf.json`, the two
`Cargo.toml` files and a few strings in `ui/`.

![The Studio](docs/studio.jpg)

You write a brief. Claude writes the script, then builds the scene in the style you
picked. The Studio plays it, exports an MP4, and uploads it with titles and captions that
Claude fills in or you type yourself.

## The 31 built-in styles

Each style is a skill, has a hand-made sample you can open and play, and a preview image.

![One frame from each style's sample](docs/styles.jpg)

| For | Styles |
| --- | --- |
| Words and opinions | Kinetic type, Quote minimal, News flash, Podcast clip |
| Explaining | Explainer, Whiteboard, Timeline, Step by step, Flashcards, Myth or fact, Code terminal |
| Lists and numbers | Countdown list, Stat reveal, Ranking bars, Versus, Before and after |
| Stories | Story captions, Chat story, Comic panels, Paper cutout, Photo story |
| Playing along | Quiz challenge |
| Places and products | Map journey, Product promo |
| Animation | Cartoon story, Stick figure, Clay story, Blocky world, Blocky avatar story, Pixel arcade, Satisfying loop |

The seven animation styles are led by movement rather than text: characters that walk and
react, stop-motion clay, a blocky isometric world, a story acted by blocky game avatars, a
pixel-art game level and a physics loop. Their guides tell Claude how to build the figure or
the simulation as code.

The Blocky avatar story sample is made to be edited. Its whole story (cast, colours, moves,
chat lines, platforms, camera) is one `STORY` table at the top of the scene, which you can
change in the Scene tab under Code. It opens with a voice-over spoken by one of this
computer's voices, and its action is timed in beats, so it stays with the voice when the
Sound tab makes the beats longer. Any scene can do the same by reading `api.beats`.

### The explainer-video collection

The app also carries 132 style guides adapted from the open-source
[explainer-video](https://github.com/doorlessai/explainer-video) project (MIT), in eight groups:
product launches, viral shorts, AI and developer workflows, investigations, business and
maps, how things work, books and mindset, and cinematic essays. They join your library the
first time the app runs, show under "more styles" when you start a short, and can be removed
or added again from the Skills page.

The originals are Three.js and WebGL templates for another tool; the Studio does not run
those. Claude reads the guide and builds a 2D scene in that look, so a 3D style comes out as
layered 2D.

Each of the 132 has a sample you can open, play, edit and export, and the self-test opens
every one. These samples are generated previews, not hand-made films: one shared scene
(`ui/samples/xv/template.js`) drawn in the style's own palette, with one of eight motifs for
its group, its three uses and its tagline. They show that the style loads and renders; they
do not show the look of the original 3D film. On the Shorts page the collection is listed
under its eight groups, each style with a small picture of its preview
(`tools/make_xv_posters.mjs` draws them with the Studio's own player). `tools/import_explainer_video.py` rebuilds
the package from a checkout of that repository.

Every scene is drawn, and pictures you add are still images. Shorts that need video
footage (a talking head, gameplay behind the captions, a screen recording) are not covered.

## Running it

You need:

- **Rust** 1.92 or newer.
- The **Tauri 2 prerequisites** for your system. On Windows that is the Microsoft C++
  Build Tools and WebView2 (already part of Windows 11). See
  <https://tauri.app/start/prerequisites/>.
- **ffmpeg** for exporting. Windows: `winget install Gyan.FFmpeg`. macOS:
  `brew install ffmpeg`. If it is not on PATH, set its location in Settings.

On Windows, double-click `run.cmd`. It checks for Rust and ffmpeg, builds, starts the app
and keeps a copy of the build output in `run.log`. Or, on any system:

```
cargo run -p reelwright                  # start the app (debug build)
cargo install tauri-cli --version "^2"   # once, for installers
cargo tauri build                        # release build and installer
```

Then, in the app:

1. **Settings** → add a Claude API key (you can keep several and switch between them) and
   load the model list.
2. **Shorts** → open a style's sample to see it play, or start a new short.
3. In the Studio: fill in the brief → **Write the script** → **Build the scene** →
   **Export MP4** → **Publish**.

To look at the interface without building anything:

```
python3 tools/serve.py        # then open http://localhost:4173/ui/
```

That is a browser demo with sample data. It talks to nothing and saves nothing.

## What has been checked, and what has not

Checked on Linux (the machine this was written on):

- `cargo test -p reelwright-core`: 70 tests. They cover the skill parser and library,
  skill packages (replace, rename, skip, and archives that try to write outside their
  folder), the voice engine against local stand-ins for ElevenLabs and Azure, the
  GitHub installer (including an archive with a path that tries to escape and a symlink),
  the Claude client against a local server that speaks the documented streaming format,
  prompt assembly, output parsing, project storage, a real ffmpeg encode, the OAuth
  redirect listener, and the full upload sequences for all three platforms against a local
  server.
- `cargo test -p reelwright-core --test live_github -- --ignored`: installs real skills
  from github.com.
- The desktop app itself, started with `REELWRIGHT_SELFTEST=1` (see below): IPC, the
  session guard, events, deleting and restoring a skill, all 31 samples and the 132 generated
  previews in the sandboxed player, a spoken voice-over from the system voices, and an export through ffmpeg that
  produced a valid 1080×1920 H.264 + AAC file with the voice in it.
- The interface in Chromium with the same content security policy the app uses.

Checked on Windows 11 (x86_64-pc-windows-msvc, Rust 1.100.1, WebView2, ffmpeg 8.1.1):
`run.cmd` builds the app without errors and starts it, and `selftest.cmd` passes all 14
steps. That covers the same ground as the Linux run: all 30 samples in the sandboxed
player, the Windows speech voices (English and Hindi on the test machine), a voice-over
fitted to the beats, and an export with the voice in it.

Not checked:

- **A macOS build.** The code has been compiled on Linux and Windows only.
- **A real Claude call.** No API key was available. The request and streaming format
  follow the current API reference (version `2026-10-21`), but the quality of scenes that
  Claude writes from these prompts has not been seen yet.
- **Real uploads.** They need your developer apps. The requests follow each platform's
  current documentation and are tested against a local stand-in, not the live services.
- **Real ElevenLabs and Azure calls.** No keys were available; both are tested against
  local stand-ins that follow their documentation. The macOS `say` voices are untested.

## Where things are

- **Shorts** is where a short starts: pick a style, or open a sample. Opening the same sample
  again shows the copy you already have, unless you changed its scene.
- **Accounts** has two tabs: the accounts you post to, and **Your shorts**, the list of
  everything kept on this computer.

## How it works

```
brief ──► script (JSON beats) ──► scene (one JavaScript file) ──► frames ──► ffmpeg ──► MP4 ──► upload
           Claude + skills         Claude + runtime + style        player
```

- **Skills** are folders with a `SKILL.md` file, the open Agent Skills layout, so skills
  written for Claude Code and other agents drop in unchanged. The Studio reads two optional
  `metadata` keys: `studio-kind` (`style`, `script`, `design`, `social`, `knowledge`) and
  `studio-engine: canvas` for skills written for the Studio's own renderer.
- **A scene** is one JavaScript file that calls `defineComposition({ duration, render })`
  and draws each frame on a 2D canvas as a pure function of time. The contract is in
  `skills/studio-runtime/SKILL.md`; the runtime is `ui/player/runtime.js`.
- **Export** renders every frame in the player, sends it to Rust as JPEG, and pipes it into
  ffmpeg. Audio files you add are mixed in; without any, the file gets a silent track.
- **Styles written for other tools** (Remotion, Manim, hosted video services) can be
  installed and are given to Claude as guidance. The Studio does not run their scripts.

### Voice-over

The Sound tab turns the script into speech, one clip per beat, and stretches each beat to
fit what was said. Pick the service, then the language; the list shows only voices that
speak it, and each has a listen button that reads a line in that language before you choose.

- **This computer's voices** need no key: Windows speech voices, `say` on macOS, `espeak-ng`
  on Linux. Windows offers more languages under Settings, Time & language, Speech.
- **ElevenLabs** and **Azure Speech** use your own key, added under Settings, Voice
  services. Keys go in the system credential store, never in a file.
- The Claude API has no speech endpoint, so the voice never comes from Claude. OpenAI's
  speech endpoint is left out because its models are due to be shut down on 6 January 2027.

Make the voice-over before building the scene, so the scene is timed to the real speech.

### Adding and removing skills

Under Skills, "Add a .skill or .zip file" and "Add a folder" install a skill from your own
computer. A `.skill` file is a zip of a skill folder; a zip or folder holding several
skills installs all of them. When a skill with the same name is already there, the Studio
asks for each one: replace it, keep both under a new name, or skip it.

The bin on a skill's row deletes it. Built-in skills are hidden instead of deleted and can
be brought back from the same page. The runtime skill cannot be removed.

### Skills from GitHub

The **Discover** tab is an index of 542 video-related skills, picked out of 18,734
`SKILL.md` files found in 55 public repositories (`tools/skill-repos.txt`). Only names,
short descriptions, licences and locations are bundled. Installing downloads the skill
from its repository, and each keeps its own licence. The **From GitHub or a folder** tab
installs from any public repository or a local folder.

To refresh the index:

```
tools/clone_skill_repos.sh /tmp/skill-repos tools/skill-repos.txt
python3 -I tools/index_skills.py /tmp/skill-repos catalog/skills-catalog.json
```

### Publishing

Each platform needs a developer app that you create once. The **Accounts** screen lists the
steps and shows the redirect address to register.

| Platform | What the Studio uses | Worth knowing |
| --- | --- | --- |
| YouTube | Data API v3 `videos.insert`, resumable upload | A vertical video of up to three minutes becomes a Short by itself. Google ends the sign-in after 7 days while the OAuth consent screen is in Testing. |
| TikTok | Content Posting API, Login Kit for Desktop | Until TikTok audits your app, posts are private only and the account must be private. "Send as a draft" puts the video in your TikTok inbox instead. |
| Instagram | Graph API with Facebook Login, resumable Reels upload | Needs a professional account linked to a Facebook Page. The Meta app has to stay in Development mode for the localhost redirect. Sign-ins last about 60 days. |

Nothing is posted until you press a Post button and confirm.

## Safety

- **Keys and tokens** go to the operating system's credential store (Windows Credential
  Manager, macOS Keychain, Secret Service on Linux), never to a file.
- **Scenes are code written by Claude**, and skills from GitHub are other people's text
  that Claude follows. So a scene runs in an iframe with `sandbox="allow-scripts"`: no
  access to the Studio page, storage or network. The frame makes no requests at all: its
  stylesheet and a one-line start-up script are written into it, the player runtime is
  handed over as a message, and the frame's own policy forbids connections. On top of
  that, every command the page sends carries a session token that code in the frame never
  sees; a command without it is refused (`src-tauri/src/lib.rs`). The self-test checks
  both.
- **Installing a skill** unpacks files and runs nothing. Links and paths that leave the
  skill folder are skipped.

## Layout

```
crates/core/     reelwright-core: skills, Claude client, generation, projects, export, uploads (no GUI code)
src-tauri/       the desktop shell: window, commands, session guard
ui/              the interface: plain HTML, CSS and JavaScript modules, no build step
  player/        the sandboxed composition runtime
  samples/       one sample scene, script and poster per style
skills/          the built-in skills (compiled into the app)
catalog/         the Discover index
tools/           demo server, catalog indexer, poster and sample-image scripts
```

## Checking a build

```
cargo test -p reelwright-core
REELWRIGHT_SELFTEST=1 cargo run -p reelwright
```

The second command (debug builds only) opens the app, runs a scripted pass through the
real IPC, player and encoder, prints a JSON report and exits with 0 when every step passed.
`REELWRIGHT_DATA_DIR=/some/folder` points the app at a different data folder.
On Windows, double-click `selftest.cmd`: it does the same with a temporary data folder and
puts the report in `run.log`. It also exports the Blocky avatar story sample in full, with
its voice-over, to `the-new-player.mp4` next to it (set `REELWRIGHT_SELFTEST_VIDEO=<file>`
to get the same from the command line).

## Not built yet

- **Video footage.** Scenes are drawn and can show still pictures. Clips of people,
  gameplay or screen recordings cannot be placed in a scene yet.
- **Running other tools' skills.** Remotion and Manim skills are guidance only. Running
  them would need an agent mode with command execution and approvals.
- **Scheduling posts**, thumbnails, and trimming or editing existing video files.

## Licences

- Fonts in `ui/fonts/` are under the SIL Open Font License; each licence text is next to
  the files.
- The pictures in `ui/samples/photo/` are drawn by `tools/make_sample_images.py`.
- `packs/explainer-video.zip` holds style guides adapted from doorlessai/explainer-video,
  copyright (c) 2026 Crazy Mei, used under the MIT licence. The licence text is inside the
  package as `LICENSE-explainer-video.txt`.
- The project itself is marked MIT in `Cargo.toml` as a placeholder. Change it as you like.
