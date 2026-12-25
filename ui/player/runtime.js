/* Reelwright composition runtime.
 *
 * Runs inside a sandboxed iframe (sandbox="allow-scripts": no same-origin access, no
 * storage, no top navigation, no requests). The Studio window hands this file to the frame
 * as text (see boot.js and js/player.js), then sends a composition as source text; this
 * file evaluates it, plays it for preview, and renders exact frames for export.
 *
 * A composition is one call:
 *
 *   defineComposition({
 *     duration: 30,              // seconds (required)
 *     fps: 30, width: 1080, height: 1920,
 *     setup(api) { return state },             // optional, runs once
 *     render(ctx, t, api, state) { ... }       // draw the frame for time t
 *   });
 *
 * The contract for authors is documented in skills/studio-runtime/SKILL.md.
 */
(() => {
  'use strict';

  const host = window.parent;
  const post = (msg, transfer) => host.postMessage({ source: 'reelwright-player', ...msg }, '*', transfer || []);

  // Nothing in here needs the app bridge. Remove it if the webview injected one.
  for (const k of ['__TAURI__', '__TAURI_INTERNALS__', '__TAURI_INVOKE_KEY__', '__TAURI_IPC__', 'ipc']) {
    try { delete window[k]; } catch (_) { /* not configurable */ }
    try { Object.defineProperty(window, k, { value: undefined, writable: false, configurable: false }); } catch (_) { /* fine */ }
  }

  const stage = document.getElementById('stage');
  const guides = document.getElementById('guides');
  let ctx = stage.getContext('2d', { alpha: false });

  // ---------------------------------------------------------------- math
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const map = (x, a, b, c, d, doClamp = true) => {
    const k = b === a ? 0 : (x - a) / (b - a);
    return lerp(c, d, doClamp ? clamp(k) : k);
  };
  const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
  const prog = (t, start, dur) => (dur <= 0 ? (t >= start ? 1 : 0) : clamp((t - start) / dur));
  const between = (t, a, b) => t >= a && t < b;
  const fade = (t, start, end, fin = 0.3, fout = 0.3) =>
    Math.min(fin <= 0 ? (t >= start ? 1 : 0) : clamp((t - start) / fin), fout <= 0 ? (t < end ? 1 : 0) : clamp((end - t) / fout));
  const stagger = (i, t, start, gap, dur) => prog(t, start + i * gap, dur);

  const ease = {
    linear: (k) => clamp(k),
    inQuad: (k) => { k = clamp(k); return k * k; },
    outQuad: (k) => { k = clamp(k); return 1 - (1 - k) * (1 - k); },
    inOutQuad: (k) => { k = clamp(k); return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; },
    inCubic: (k) => { k = clamp(k); return k * k * k; },
    outCubic: (k) => { k = clamp(k); return 1 - Math.pow(1 - k, 3); },
    inOutCubic: (k) => { k = clamp(k); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; },
    outQuart: (k) => { k = clamp(k); return 1 - Math.pow(1 - k, 4); },
    outExpo: (k) => { k = clamp(k); return k === 1 ? 1 : 1 - Math.pow(2, -10 * k); },
    inOutExpo: (k) => {
      k = clamp(k);
      if (k === 0 || k === 1) return k;
      return k < 0.5 ? Math.pow(2, 20 * k - 10) / 2 : (2 - Math.pow(2, -20 * k + 10)) / 2;
    },
    inBack: (k) => { k = clamp(k); const c = 1.70158; return (c + 1) * k * k * k - c * k * k; },
    outBack: (k) => { k = clamp(k); const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
    outElastic: (k) => {
      k = clamp(k);
      if (k === 0 || k === 1) return k;
      return Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
    },
    outBounce: (k) => {
      k = clamp(k);
      const n = 7.5625, d = 2.75;
      if (k < 1 / d) return n * k * k;
      if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75;
      if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375;
      return n * (k -= 2.625 / d) * k + 0.984375;
    },
  };
  // Damped spring from 0 to 1 that overshoots. bounce 0 = none, 1 = lively.
  const spring = (k, bounce = 0.4) => {
    k = clamp(k);
    if (k === 0 || k === 1) return k;
    const damping = lerp(9, 3.2, clamp(bounce));
    return 1 - Math.exp(-damping * k) * Math.cos(lerp(0, 11, clamp(bounce)) * k);
  };

  // ---------------------------------------------------------------- deterministic randomness
  const hashSeed = (seed) => {
    const s = String(seed);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  const mulberry = (a) => () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const rand = (seed) => mulberry(hashSeed(seed))();
  const rng = (seed) => mulberry(hashSeed(seed));
  const noise = (x, y = 0) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const v = (ix, iy) => rand(ix * 374761393 + iy * 668265263);
    const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
    return lerp(lerp(v(xi, yi), v(xi + 1, yi), u), lerp(v(xi, yi + 1), v(xi + 1, yi + 1), u), w);
  };

  // ---------------------------------------------------------------- colour
  const parseColor = (c) => {
    c = String(c).trim();
    if (c[0] === '#') {
      let h = c.slice(1);
      if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join('');
      const n = parseInt(h.slice(0, 6), 16);
      const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
    }
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (m) {
      const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return [p[0] || 0, p[1] || 0, p[2] || 0, p.length > 3 ? p[3] : 1];
    }
    return [255, 255, 255, 1];
  };
  const rgba = (color, a = 1) => {
    const [r, g, b, a0] = parseColor(color);
    return `rgba(${r},${g},${b},${+(a0 * clamp(a)).toFixed(4)})`;
  };
  const mix = (c1, c2, k) => {
    const a = parseColor(c1), b = parseColor(c2);
    k = clamp(k);
    return `rgba(${Math.round(lerp(a[0], b[0], k))},${Math.round(lerp(a[1], b[1], k))},${Math.round(lerp(a[2], b[2], k))},${+lerp(a[3], b[3], k).toFixed(4)})`;
  };

  // ---------------------------------------------------------------- fonts
  const FONTS = {
    impact: 'Anton',            // tall condensed headline face
    sans: 'Archivo',            // variable grotesque, weights 100–900, widths 62–125
    serif: 'Fraunces',          // soft display serif, weights 100–900
    round: 'Fredoka',           // friendly rounded, weights 300–700
    mono: 'JetBrains Mono',     // weights 100–800
    hand: 'Caveat',             // handwriting, weights 400–700
    devanagari: 'Noto Sans Devanagari', // Hindi and other Devanagari text, weights 100–900
  };
  const FALLBACK = '"Noto Sans Devanagari", system-ui, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

  // ---------------------------------------------------------------- runtime state
  let W = 1080, H = 1920, FPS = 30, DURATION = 1;
  let comp = null, state = undefined;
  let playing = false, loop = true, time = 0, clockStart = 0, raf = 0, lastTimePost = 0;
  let guidesOn = false, failed = false;
  const assets = new Map();
  // The script's beats, when the host sends them: a scene can time itself to them.
  let beats = Object.freeze([]);
  let safe = {};

  const computeSafe = () => {
    // Room the platforms cover with their own UI, scaled from a 1080x1920 frame.
    const sx = W / 1080, sy = H / 1920;
    const top = Math.round(200 * sy), bottom = Math.round(400 * sy), left = Math.round(64 * sx), right = Math.round(150 * sx);
    safe = Object.freeze({ top, bottom, left, right, x: left, y: top, w: W - left - right, h: H - top - bottom, cx: left + (W - left - right) / 2, cy: top + (H - top - bottom) / 2 });
  };

  const makeCanvas = (w, h) => {
    if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  // ---------------------------------------------------------------- drawing helpers
  const stops = (g, list) => {
    list.forEach((s, i) => {
      if (Array.isArray(s)) g.addColorStop(clamp(s[0]), s[1]);
      else g.addColorStop(list.length === 1 ? 0 : i / (list.length - 1), s);
    });
    return g;
  };
  const linear = (c, x0, y0, x1, y1, list) => stops(c.createLinearGradient(x0, y0, x1, y1), list);
  const radial = (c, x, y, r0, r1, list) => stops(c.createRadialGradient(x, y, Math.max(0, r0), x, y, Math.max(0.001, r1)), list);
  const fill = (c, style) => {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = Array.isArray(style) ? linear(c, 0, 0, 0, H, style) : style;
    c.fillRect(0, 0, W, H);
    c.restore();
  };
  const rrect = (c, x, y, w, h, r = 0) => {
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  };
  const shadow = (c, color, blur, dx = 0, dy = 0) => { c.shadowColor = color; c.shadowBlur = blur; c.shadowOffsetX = dx; c.shadowOffsetY = dy; };
  const noShadow = (c) => { c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetX = 0; c.shadowOffsetY = 0; };

  // Film grain: one small noise tile per seed, tiled over the frame. Cheap and stable per frame.
  const grainTiles = new Map();
  const grain = (c, t, amount = 0.06) => {
    const frame = Math.floor(t * FPS) % 8;
    let tile = grainTiles.get(frame);
    if (!tile) {
      tile = makeCanvas(256, 256);
      const g = tile.getContext('2d');
      const im = g.createImageData(256, 256);
      const r = rng('grain' + frame);
      for (let i = 0; i < im.data.length; i += 4) {
        const v = Math.floor(r() * 255);
        im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
        im.data[i + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      grainTiles.set(frame, tile);
    }
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = clamp(amount);
    c.globalCompositeOperation = 'overlay';
    c.fillStyle = c.createPattern(tile, 'repeat');
    c.fillRect(0, 0, W, H);
    c.restore();
  };
  const vignette = (c, amount = 0.4) => {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = radial(c, W / 2, H / 2, Math.min(W, H) * 0.35, Math.hypot(W, H) * 0.62, [[0, 'rgba(0,0,0,0)'], [1, `rgba(0,0,0,${clamp(amount)})`]]);
    c.fillRect(0, 0, W, H);
    c.restore();
  };

  // ---------------------------------------------------------------- text
  const quote = (family) => (/^[\w-]+$/.test(family) ? family : `"${String(family).replace(/"/g, '')}"`);
  const font = (c, size, family = FONTS.sans, weight = 700, style = 'normal') => {
    const f = `${style} ${weight} ${Math.max(1, size)}px ${quote(family)}, ${FALLBACK}`;
    c.font = f;
    return f;
  };
  const spacing = (c, px) => { if ('letterSpacing' in c) c.letterSpacing = `${px || 0}px`; };
  // Width of a string at a size, for layouts worked out in setup (no canvas needed).
  let scratch = null;
  const measure = (str, size = 96, family = FONTS.sans, weight = 700, style = 'normal') => {
    scratch = scratch || makeCanvas(8, 8).getContext('2d');
    font(scratch, size, family, weight, style);
    return scratch.measureText(String(str)).width;
  };
  const wrap = (c, text, maxW) => {
    const out = [];
    for (const para of String(text).split('\n')) {
      const words = para.split(/\s+/).filter(Boolean);
      let line = '';
      for (const w of words) {
        const trial = line ? line + ' ' + w : w;
        if (line && c.measureText(trial).width > maxW) { out.push(line); line = w; } else line = trial;
      }
      out.push(line);
    }
    return out;
  };
  // Largest size (<= maxSize) at which the text fits maxW within maxLines.
  const fit = (c, text, maxW, maxSize, o = {}) => {
    const { family = FONTS.sans, weight = 700, minSize = 24, maxLines = 3, letterSpacing = 0 } = o;
    let size = maxSize, lines = [];
    for (; size >= minSize; size -= Math.max(1, Math.round(size * 0.04))) {
      font(c, size, family, weight);
      spacing(c, letterSpacing);
      lines = wrap(c, text, maxW);
      if (lines.length <= maxLines && lines.every((l) => c.measureText(l).width <= maxW)) break;
    }
    return { size: Math.max(size, minSize), lines };
  };
  // Draw a block of text. x,y is the anchor given by align / valign.
  const text = (c, str, x, y, o = {}) => {
    const {
      size = 96, family = FONTS.sans, weight = 700, style = 'normal', color = '#fff', align = 'center', valign = 'middle',
      maxW = safe.w, lineHeight = 1.08, stroke = null, strokeWidth = 0, letterSpacing = 0, upper = false, maxLines = 6,
      shrink = true, alpha = 1,
    } = o;
    str = upper ? String(str).toUpperCase() : String(str);
    let useSize = size, lines;
    if (shrink) ({ size: useSize, lines } = fit(c, str, maxW, size, { family, weight, maxLines, letterSpacing, minSize: Math.min(size, 28) }));
    font(c, useSize, family, weight, style);
    spacing(c, letterSpacing);
    if (!lines) lines = wrap(c, str, maxW);
    const lh = useSize * lineHeight;
    const height = lines.length * lh;
    const top = valign === 'top' ? y : valign === 'bottom' ? y - height : y - height / 2;
    c.save();
    c.globalAlpha *= clamp(alpha);
    c.textAlign = align;
    c.textBaseline = 'middle';
    let width = 0;
    lines.forEach((line, i) => {
      const ly = top + lh * (i + 0.5);
      width = Math.max(width, c.measureText(line).width);
      if (stroke && strokeWidth > 0) { c.lineJoin = 'round'; c.lineWidth = strokeWidth; c.strokeStyle = stroke; c.strokeText(line, x, ly); }
      c.fillStyle = color;
      c.fillText(line, x, ly);
    });
    c.restore();
    spacing(c, 0);
    return { lines, width, height, size: useSize, top };
  };
  // Lay text out word by word so each word can animate. fn(i, n, word) returns
  // { a, dx, dy, s, rot, color } (all optional) for that word.
  const words = (c, str, x, y, o = {}, fn = null) => {
    const {
      size = 96, family = FONTS.sans, weight = 800, color = '#fff', align = 'center', valign = 'middle', maxW = safe.w,
      lineHeight = 1.1, upper = false, maxLines = 6, stroke = null, strokeWidth = 0, shrink = true,
    } = o;
    str = upper ? String(str).toUpperCase() : String(str);
    let useSize = size, lines;
    if (shrink) ({ size: useSize, lines } = fit(c, str, maxW, size, { family, weight, maxLines, minSize: Math.min(size, 28) }));
    font(c, useSize, family, weight);
    if (!lines) lines = wrap(c, str, maxW);
    const lh = useSize * lineHeight, height = lines.length * lh;
    const top = valign === 'top' ? y : valign === 'bottom' ? y - height : y - height / 2;
    const space = c.measureText(' ').width;
    const total = lines.reduce((n, l) => n + l.split(' ').filter(Boolean).length, 0);
    let index = 0;
    const boxes = [];
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    lines.forEach((line, li) => {
      const parts = line.split(' ').filter(Boolean);
      const widths = parts.map((p) => c.measureText(p).width);
      const lineW = widths.reduce((a, b) => a + b, 0) + space * Math.max(0, parts.length - 1);
      let cx = align === 'left' ? x : align === 'right' ? x - lineW : x - lineW / 2;
      const cy = top + lh * (li + 0.5);
      parts.forEach((word, wi) => {
        const wx = cx + widths[wi] / 2;
        const k = fn ? fn(index, total, word) || {} : {};
        const a = k.a === undefined ? 1 : clamp(k.a);
        boxes.push({ word, x: wx, y: cy, w: widths[wi], h: lh, index });
        if (a > 0.001) {
          c.save();
          c.globalAlpha *= a;
          c.translate(wx + (k.dx || 0), cy + (k.dy || 0));
          if (k.rot) c.rotate(k.rot);
          if (k.s !== undefined && k.s !== 1) c.scale(k.s, k.s);
          if (stroke && strokeWidth > 0) { c.lineJoin = 'round'; c.lineWidth = strokeWidth; c.strokeStyle = stroke; c.strokeText(word, 0, 0); }
          c.fillStyle = k.color || color;
          c.fillText(word, 0, 0);
          c.restore();
        }
        cx += widths[wi] + space;
        index++;
      });
    });
    c.restore();
    return { lines, height, size: useSize, top, boxes };
  };
  // Subtitles: shows the cue active at time t in the lower safe area, lighting up words
  // as they are spoken. cues = [{ start, end, text }].
  const caption = (c, t, cues, o = {}) => {
    const cue = cues.find((q) => t >= q.start && t < q.end);
    if (!cue || !cue.text) return null;
    const {
      size = 58, family = FONTS.sans, weight = 800, color = '#ffffff', hi = '#ffe45c', bg = 'rgba(0,0,0,0.55)',
      y = H - safe.bottom - 40, maxW = safe.w - 40, pad = 26, radius = 22, upper = false,
    } = o;
    const str = upper ? cue.text.toUpperCase() : cue.text;
    const f = fit(c, str, maxW, size, { family, weight, maxLines: 2, minSize: 30 });
    font(c, f.size, family, weight);
    const lh = f.size * 1.16, h = f.lines.length * lh;
    const w = Math.max(...f.lines.map((l) => c.measureText(l).width));
    const a = fade(t, cue.start, cue.end, 0.12, 0.12);
    c.save();
    c.globalAlpha *= a;
    if (bg) { c.fillStyle = bg; rrect(c, safe.cx - w / 2 - pad, y - h - pad, w + pad * 2, h + pad * 2, radius); c.fill(); }
    const p = prog(t, cue.start, Math.max(0.2, (cue.end - cue.start) * 0.92));
    words(c, str, safe.cx, y - h / 2, { size: f.size, family, weight, color, maxW, shrink: false, lineHeight: 1.16 },
      (i, n) => ({ color: (i + 0.5) / n <= p ? hi : color }));
    c.restore();
    return cue;
  };

  // ---------------------------------------------------------------- images
  const img = (name) => assets.get(String(name)) || null;
  // object-fit: cover, with zoom (>= 1) and a focal point px,py in 0..1 for slow pans.
  const cover = (c, image, x, y, w, h, o = {}) => {
    if (!image) return false;
    const { zoom = 1, px = 0.5, py = 0.5, r = 0, alpha = 1 } = o;
    const scale = Math.max(w / image.width, h / image.height) * Math.max(1, zoom);
    const dw = image.width * scale, dh = image.height * scale;
    c.save();
    c.globalAlpha *= clamp(alpha);
    rrect(c, x, y, w, h, r);
    c.clip();
    c.drawImage(image, x - (dw - w) * clamp(px), y - (dh - h) * clamp(py), dw, dh);
    c.restore();
    return true;
  };
  const contain = (c, image, x, y, w, h, o = {}) => {
    if (!image) return false;
    const scale = Math.min(w / image.width, h / image.height) * (o.zoom || 1);
    const dw = image.width * scale, dh = image.height * scale;
    c.save();
    c.globalAlpha *= clamp(o.alpha === undefined ? 1 : o.alpha);
    c.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    c.restore();
    return true;
  };

  const makeApi = () => Object.freeze({
    W, H, fps: FPS, duration: DURATION, safe, FONTS,
    clamp, lerp, map, smooth, prog, between, fade, stagger, ease, spring,
    rand, rng, noise, rgba, mix,
    fill, linear, radial, rrect, shadow, noShadow, grain, vignette,
    font, measure, wrap, fit, text, words, caption,
    img, cover, contain,
    beats,
  });
  let api = null;

  // ---------------------------------------------------------------- evaluation
  const describe = (err, phase, t) => {
    let message = err && err.message ? `${err.name || 'Error'}: ${err.message}` : String(err);
    let line = null;
    const m = err && err.stack && err.stack.match(/scene\.js:(\d+)(?::(\d+))?/);
    if (m) line = Math.max(1, Number(m[1]) - lineOffset - 1);
    if (line) message += ` (scene.js line ${line})`;
    if (typeof t === 'number') message += ` at ${t.toFixed(2)}s`;
    return { phase, message, line, at: typeof t === 'number' ? t : null };
  };
  // Engines wrap `new Function` bodies in a header of a few lines; measure it once.
  let lineOffset = 0;
  try {
    new Function('throw new Error("probe")\n//# sourceURL=scene.js')();
  } catch (e) {
    const m = e.stack && e.stack.match(/scene\.js:(\d+)/);
    lineOffset = m ? Number(m[1]) - 1 : 0;
  }

  // Time and randomness the composition may reach for are tied to the frame being drawn,
  // so a frame always renders the same way.
  let frameRandom = mulberry(1);
  const realNow = performance.now.bind(performance);
  Math.random = () => frameRandom();
  try { Date.now = () => Math.round(time * 1000); } catch (_) { /* fine */ }
  try { performance.now = () => time * 1000; } catch (_) { /* fine */ }

  const drawFrame = (t) => {
    time = t;
    frameRandom = mulberry(0x9e3779b9);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    noShadow(ctx);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    try {
      comp.render(ctx, t, api, state);
    } finally {
      ctx.restore();
    }
  };

  const safely = (t, phase) => {
    try {
      drawFrame(t);
      return true;
    } catch (err) {
      failed = true;
      playing = false;
      cancelAnimationFrame(raf);
      post({ type: 'error', ...describe(err, phase, t) });
      return false;
    }
  };

  const drawGuides = () => {
    const g = guides.getContext('2d');
    guides.width = W;
    guides.height = H;
    g.clearRect(0, 0, W, H);
    if (!guidesOn) return;
    g.fillStyle = 'rgba(255, 82, 82, 0.16)';
    g.fillRect(0, 0, W, safe.top);
    g.fillRect(0, H - safe.bottom, W, safe.bottom);
    g.fillRect(0, safe.top, safe.left, safe.h);
    g.fillRect(W - safe.right, safe.top, safe.right, safe.h);
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.setLineDash([14, 12]);
    g.lineWidth = 3;
    g.strokeRect(safe.x, safe.y, safe.w, safe.h);
    g.setLineDash([]);
    g.font = '600 26px system-ui, sans-serif';
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillText('platform UI covers the shaded area', safe.x + 16, safe.y - 18);
  };

  const load = async (msg) => {
    cancelAnimationFrame(raf);
    playing = false;
    failed = false;
    comp = null;
    state = undefined;
    for (const b of assets.values()) { try { b.close(); } catch (_) { /* already closed */ } }
    assets.clear();
    for (const a of msg.assets || []) assets.set(a.name, a.bitmap);
    beats = Object.freeze((Array.isArray(msg.beats) ? msg.beats : []).slice(0, 200).map((b) => Object.freeze({
      start: Number(b && b.start) || 0, end: Number(b && b.end) || 0, role: String((b && b.role) || ''),
      screen: String((b && b.screen) || ''), voice: String((b && b.voice) || ''), visual: String((b && b.visual) || ''),
    })));

    let defined = null;
    const defineComposition = (def) => { defined = def; };
    try {
      frameRandom = mulberry(0x51ed270b);
      const run = new Function('defineComposition', `"use strict";\n${msg.code}\n//# sourceURL=scene.js`);
      run(defineComposition);
      if (!defined || typeof defined.render !== 'function') throw new Error('The composition must call defineComposition({ duration, render(ctx, t, api, state) { ... } }).');
      const d = Number(typeof defined.duration === 'function' ? defined.duration({ beats }) : defined.duration);
      if (!(d > 0) || d > 600) throw new Error('duration must be a number of seconds between 0 and 600.');
      W = evenClamp(defined.width, 1080);
      H = evenClamp(defined.height, 1920);
      FPS = Math.round(clamp(Number(defined.fps) || 30, 12, 60));
      DURATION = d;
      stage.width = W;
      stage.height = H;
      ctx = stage.getContext('2d', { alpha: false });
      computeSafe();
      api = makeApi();
      comp = defined;
      time = 0;
      state = typeof comp.setup === 'function' ? await comp.setup(api) : undefined;
    } catch (err) {
      failed = true;
      post({ type: 'error', ...describe(err, 'load') });
      return;
    }
    drawGuides();
    if (!safely(clamp(msg.at || 0, 0, DURATION), 'render')) return;
    post({ type: 'loaded', duration: DURATION, fps: FPS, width: W, height: H, frames: Math.round(DURATION * FPS) });
  };
  const evenClamp = (v, fallback) => {
    const n = Math.round(Number(v) || fallback);
    return Math.max(2, Math.min(4096, n - (n % 2)));
  };

  // Render a spread of frames to catch errors that only show up later in the timeline.
  const check = (samples) => {
    if (!comp) return post({ type: 'checked', ok: false, error: { message: 'Nothing is loaded.' } });
    const n = Math.max(2, Math.min(60, samples || 16));
    const started = realNow();
    for (let i = 0; i < n; i++) {
      const t = Math.min(DURATION - 1 / FPS, (i / (n - 1)) * DURATION);
      try {
        drawFrame(Math.max(0, t));
      } catch (err) {
        failed = true;
        return post({ type: 'checked', ok: false, error: describe(err, 'render', t) });
      }
    }
    const ms = (realNow() - started) / n;
    safely(time > DURATION ? 0 : time, 'render');
    post({ type: 'checked', ok: true, msPerFrame: Math.round(ms * 10) / 10 });
  };

  const tick = () => {
    if (!playing) return;
    let t = (realNow() - clockStart) / 1000;
    if (t >= DURATION) {
      if (loop) { clockStart = realNow(); t = 0; post({ type: 'looped' }); }
      else { playing = false; safely(DURATION - 1 / FPS, 'render'); post({ type: 'time', t: DURATION }); post({ type: 'ended' }); return; }
    }
    // Snap to the frame grid so the preview shows what the export will.
    const snapped = Math.floor(t * FPS) / FPS;
    if (!safely(snapped, 'render')) return;
    const now = realNow();
    if (now - lastTimePost > 60) { lastTimePost = now; post({ type: 'time', t }); }
    raf = requestAnimationFrame(tick);
  };

  const exportFrame = async (msg) => {
    if (!comp) return post({ type: 'error', phase: 'frame', message: 'Nothing is loaded.' });
    const t = msg.index / FPS;
    try {
      drawFrame(t);
      const blob = await new Promise((resolve, reject) =>
        stage.toBlob((b) => (b ? resolve(b) : reject(new Error('The frame could not be encoded.'))), msg.format || 'image/jpeg', msg.quality || 0.95));
      const data = await blob.arrayBuffer();
      post({ type: 'frame', index: msg.index, data }, [data]);
    } catch (err) {
      post({ type: 'error', ...describe(err, 'frame', t), index: msg.index });
    }
  };

  const loadFonts = async (list) => {
    let ok = 0;
    await Promise.all((list || []).map(async (f) => {
      try {
        const face = new FontFace(f.family, f.data, f.descriptors || {});
        await face.load();
        document.fonts.add(face);
        ok++;
      } catch (_) { /* a missing font falls back to the system face */ }
    }));
    return ok;
  };

  window.addEventListener('message', async (ev) => {
    if (ev.source !== host || !ev.data || ev.data.target !== 'reelwright-player') return;
    const msg = ev.data;
    switch (msg.type) {
      case 'init': {
        const fonts = await loadFonts(msg.fonts);
        post({ type: 'ready', fonts });
        break;
      }
      case 'load': await load(msg); break;
      case 'check': check(msg.samples); break;
      case 'play':
        if (!comp || failed) break;
        loop = msg.loop !== false;
        if (time >= DURATION - 1 / FPS) time = 0;
        clockStart = realNow() - time * 1000;
        playing = true;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(tick);
        break;
      case 'pause': playing = false; cancelAnimationFrame(raf); break;
      case 'seek':
        if (!comp || failed) break;
        if (playing) clockStart = realNow() - clamp(msg.t, 0, DURATION) * 1000;
        else safely(Math.floor(clamp(msg.t, 0, Math.max(0, DURATION - 1 / FPS)) * FPS) / FPS, 'render');
        post({ type: 'time', t: clamp(msg.t, 0, DURATION) });
        break;
      case 'frame': playing = false; cancelAnimationFrame(raf); await exportFrame(msg); break;
      case 'guides': guidesOn = !!msg.on; drawGuides(); break;
      default: break;
    }
  });

  computeSafe();
  post({ type: 'boot' });
})();
