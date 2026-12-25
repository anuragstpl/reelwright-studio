---
name: studio-runtime
description: The contract for writing a Reelwright composition - one JavaScript file that draws every frame of a vertical short on a 2D canvas. Always loaded when a scene is written or revised.
license: MIT
metadata:
  studio-kind: core
  studio-engine: canvas
  studio-title: Studio runtime
---

# Studio runtime

A composition is one JavaScript file. The Studio runs it in a sandboxed player: live for
preview, then frame by frame for export. The file calls `defineComposition` once.

```js
defineComposition({
  duration: 24,          // seconds, required
  fps: 30,               // optional, default 30
  width: 1080, height: 1920,   // optional, default 1080 x 1920
  setup(api) { return state; },            // optional, runs once; may be async
  render(ctx, t, api, state) { /* draw the frame for time t */ },
});
```

`ctx` is a `CanvasRenderingContext2D`. `t` is the time of the frame in seconds, from 0 to
`duration`. The frame is cleared to black before each `render`.

## The one rule that matters

`render` must be a pure function of `t`. Export calls it for frame 0, 1, 2, ... and a scrub
can ask for any frame in any order. So:

- Never accumulate across frames (`x += speed`). Compute from `t` (`x = start + speed * t`).
- No `Date`, `performance.now`, timers, `requestAnimationFrame`, DOM, `fetch`, `import`,
  workers, or network. The sandbox has no network and no page to touch.
- Randomness comes from `api.rand(seed)` or `api.rng(seed)`. The same seed gives the same
  value on every frame.
- Precompute anything heavy in `setup` (particle positions, offscreen canvases, layouts)
  and return it as `state`.
- Wrap each drawing block that changes transforms, alpha, clip or shadows in
  `ctx.save()` / `ctx.restore()`.

## Frame, safe area, time

```
api.W, api.H        frame size in pixels
api.fps, api.duration
api.beats           the script's beats: [{ start, end, role, screen, voice, visual }], or [] when there is no script
api.safe            { top, bottom, left, right, x, y, w, h, cx, cy }
```

`api.safe` is the part of the frame the platforms do not cover with their own buttons and
captions (about 200 px at the top, 400 px at the bottom, 150 px on the right of a
1080 x 1920 frame). Keep all text and anything the viewer must read inside
`safe.x .. safe.x + safe.w` and `safe.y .. safe.y + safe.h`. Backgrounds fill the whole frame.

## Timing helpers

```
api.prog(t, start, dur)            0..1 progress of a move that starts at `start`
api.between(t, a, b)               true while a <= t < b
api.fade(t, start, end, in, out)   0..1 envelope: fades in after start, out before end
api.stagger(i, t, start, gap, dur) prog for the i-th item of a staggered group
api.ease.outCubic(k) ...           linear, inQuad, outQuad, inOutQuad, inCubic, outCubic,
                                   inOutCubic, outQuart, outExpo, inOutExpo, inBack, outBack,
                                   outElastic, outBounce   (all clamp k to 0..1)
api.spring(k, bounce)              0..1 with overshoot; bounce 0 (none) to 1 (lively)
api.clamp(x, a, b)  api.lerp(a, b, k)  api.map(x, a, b, c, d)  api.smooth(k)
```

Typical move: `const k = api.ease.outCubic(api.prog(t, 1.2, 0.5)); const y = api.lerp(H + 200, 900, k);`

## Randomness

```
api.rand(seed)     one stable number in 0..1 for a seed (number or string)
api.rng(seed)      a generator: const r = api.rng('stars'); r(); r(); ...
api.noise(x, y)    smooth noise in 0..1, good for drift: api.noise(i, t * 0.3)
```

## Colour and painting

```
api.rgba('#ff5a36', 0.5)                 hex or rgb() plus alpha
api.mix('#111', '#f40', k)               blend two colours
api.fill(ctx, '#101014')                 fill the frame; an array makes a top-to-bottom gradient
api.linear(ctx, x0, y0, x1, y1, stops)   stops: ['#a', '#b'] or [[0, '#a'], [0.6, '#b'], [1, '#c']]
api.radial(ctx, x, y, r0, r1, stops)
api.rrect(ctx, x, y, w, h, r)            rounded-rectangle path; follow with ctx.fill() or ctx.stroke()
api.shadow(ctx, color, blur, dx, dy)     api.noShadow(ctx)
api.grain(ctx, t, 0.06)                  film grain over the frame; call last
api.vignette(ctx, 0.4)
```

Everything else is the plain canvas API: paths, arcs, `ctx.clip()`, `globalCompositeOperation`,
`ctx.filter`, transforms.

## Text

Fonts available (use these names, nothing else is installed for sure):

| `api.FONTS` key | family | use |
| --- | --- | --- |
| `impact` | Anton | tall condensed headlines, one weight |
| `sans` | Archivo | workhorse grotesque, weights 100-900 |
| `serif` | Fraunces | warm display serif, weights 100-900 |
| `round` | Fredoka | friendly rounded, weights 300-700 |
| `mono` | JetBrains Mono | labels, numbers, code, weights 100-800 |
| `hand` | Caveat | handwriting, weights 400-700 |
| `devanagari` | Noto Sans Devanagari | Hindi and other Devanagari scripts |

Text in other scripts falls back to system fonts. Emoji draw in colour.

```
api.text(ctx, str, x, y, opts) -> { lines, width, height, size, top }
```

Draws a wrapped block anchored at `x, y`. Options (defaults in brackets): `size` [96],
`family` [Archivo], `weight` [700], `color` ['#fff'], `align` 'left' | 'center' | 'right'
[center], `valign` 'top' | 'middle' | 'bottom' [middle], `maxW` [safe.w], `lineHeight` [1.08],
`upper` [false], `letterSpacing` px [0], `stroke` + `strokeWidth`, `maxLines` [6],
`alpha` [1], `shrink` [true] (shrinks the size until the text fits `maxW` and `maxLines`).

```
api.words(ctx, str, x, y, opts, (i, n, word) => ({ a, dx, dy, s, rot, color }))
```

Same layout, but each word is drawn separately so it can animate. The callback gets the
word index and total and returns any of: `a` alpha, `dx` / `dy` offset in px, `s` scale,
`rot` radians, `color`. Returns `{ lines, height, size, top, boxes }` where `boxes` holds
each word's centre and size.

```
api.caption(ctx, t, cues, opts)
```

Subtitles in the lower safe area. `cues` is `[{ start, end, text }]`; the active cue is
shown and its words light up as time passes. Options: `size` [58], `color`, `hi` highlight
colour, `bg` pill colour (or `null`), `y`, `upper`.

Lower-level: `api.font(ctx, size, family, weight)` sets `ctx.font`; `api.wrap(ctx, str, maxW)`
returns lines for the current font; `api.fit(ctx, str, maxW, maxSize, { family, weight, maxLines })`
returns `{ size, lines }`; `api.measure(str, size, family, weight)` returns a width in pixels
and needs no canvas, so it can be used in `setup` to work out layouts once.

## Images

Only images the user added to the project exist. The request lists their file names.

```
const pic = api.img('icebox.png');        // ImageBitmap, or null when the name is unknown
api.cover(ctx, pic, x, y, w, h, { zoom: 1.1, px: 0.5, py: 0.4, r: 32, alpha: 1 });
api.contain(ctx, pic, x, y, w, h);
```

`cover` fills the box and crops; animate `zoom`, `px`, `py` for a slow push or pan. Both
return `false` when the image is missing, so a fallback can be drawn.

## Structure that works

Put the timeline in data, then draw from it:

```js
const BEATS = [
  { start: 0,   end: 2.4, text: 'WHY 60?' },
  { start: 2.4, end: 6.0, text: 'BABYLON COUNTED IN SIXTIES' },
];

defineComposition({
  duration: 6,
  setup(api) {
    const r = api.rng('dust');
    return { dust: Array.from({ length: 60 }, () => ({ x: r(), y: r(), z: 0.3 + r() * 0.7 })) };
  },
  render(ctx, t, api, state) {
    const { W, H, safe, ease, prog, fade } = api;
    api.fill(ctx, ['#14110f', '#2a1d14']);

    // Background layer: slow drifting dust, computed from t.
    for (const d of state.dust) {
      const y = ((d.y + t * 0.02 * d.z) % 1) * H;
      ctx.fillStyle = api.rgba('#f6c453', 0.12 * d.z);
      ctx.beginPath();
      ctx.arc(d.x * W, y, 3 + 5 * d.z, 0, Math.PI * 2);
      ctx.fill();
    }

    // One beat on screen at a time, each with an entrance and an exit.
    for (const b of BEATS) {
      if (!api.between(t, b.start - 0.1, b.end + 0.3)) continue;
      const a = fade(t, b.start, b.end, 0.25, 0.25);
      api.words(ctx, b.text, safe.cx, safe.cy, { size: 170, family: api.FONTS.impact, maxW: safe.w, color: '#fff4dc' },
        (i) => {
          const k = ease.outBack(api.stagger(i, t, b.start, 0.07, 0.4));
          return { a: a * k, dy: (1 - k) * 80, s: 0.8 + 0.2 * k };
        });
    }
    api.grain(ctx, t, 0.05);
  },
});
```

## Checklist before returning the file

- `duration` equals the end of the last beat. It may also be a function, `duration: ({ beats }) => seconds`,
  for a scene that times itself from `api.beats` and so follows a voice-over that lengthens the beats.
- Every beat's on-screen text appears during its time span and is readable for at least 1.2 s.
- Something is moving in every second: no frame is fully static for more than a second.
- Text sits inside the safe area and contrasts with what is behind it.
- No state carried between frames, no banned APIs, no image names that were not listed.
