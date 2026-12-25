// Host side of the composition player.
//
// The composition is JavaScript written by Claude. It runs in an iframe with
// sandbox="allow-scripts" only: a separate origin with no access to this page, to storage,
// or to the app's commands. Everything crosses the boundary as messages.

import { playerFonts } from './fonts.js';

const TARGET = 'reelwright-player';
const BASE = new URL('../player/', import.meta.url);

// The frame makes no requests of its own. Its stylesheet and a one-line start-up script are
// written into the document; the runtime is handed over as a message and evaluated there.
// (A frame that fetched them by URL worked in WebKit and in Chrome, but not in WebView2 on
// Windows.) The start-up script is the one inline script the app's content security policy
// allows, by hash: a test in crates/core/tests checks that the two stay in step.
const FRAME_POLICY = "connect-src 'none'; img-src data: blob:; font-src data:; media-src 'none'; frame-src 'none'; "
  + "worker-src 'none'; object-src 'none'; manifest-src 'none'; base-uri 'none'; form-action 'none'";

let parts = null;
function playerParts() {
  if (!parts) {
    const text = async (name) => {
      const res = await fetch(new URL(name, BASE));
      if (!res.ok) throw new Error(`${name} answered ${res.status}`);
      return res.text();
    };
    parts = Promise.all([text('boot.js'), text('runtime.js'), text('player.css')])
      .then(([boot, runtime, css]) => ({ boot: boot.trim(), runtime, css }));
    parts.catch(() => { parts = null; });
  }
  return parts;
}

const STALLED = {
  files: 'its files could not be read',
  frame: 'its frame did not run',
  runtime: 'the player script did not run',
  fonts: 'the fonts did not load',
};

export class Player {
  /** @param {HTMLElement} box element the frame fills */
  constructor(box) {
    this.listeners = {};
    this.pending = {};
    this.meta = null;
    this.stage = 'files';
    this.blocked = [];
    this.frame = document.createElement('iframe');
    this.frame.setAttribute('sandbox', 'allow-scripts');
    this.frame.setAttribute('title', 'Preview');
    this.onMessage = (ev) => this.receive(ev);
    window.addEventListener('message', this.onMessage);
    this.ready = new Promise((resolve, reject) => {
      this.pending.ready = { resolve, reject };
      setTimeout(() => {
        const why = STALLED[this.stage] || this.stage;
        const seen = this.blocked.length ? ` (blocked: ${[...new Set(this.blocked)].slice(0, 3).join(', ')})` : '';
        this.settle('ready', false, new Error(`The preview did not start: ${why}${seen}.`));
      }, 15000);
    });
    this.ready.catch(() => {});
    box.append(this.frame);
    this.start();
  }

  async start() {
    try {
      this.parts = await playerParts();
    } catch (err) {
      this.settle('ready', false, new Error(`The preview did not start: its files could not be read (${err.message}).`));
      return;
    }
    if (!this.pending.ready) return;
    this.stage = 'frame';
    this.frame.srcdoc = '<!doctype html><html><head><meta charset="utf-8">'
      + `<meta http-equiv="Content-Security-Policy" content="${FRAME_POLICY}"><style>${this.parts.css}</style></head>`
      + '<body><div class="frame"><canvas id="stage" width="1080" height="1920"></canvas><canvas id="guides" width="1080" height="1920"></canvas></div>'
      + `<script>${this.parts.boot}</` + 'script></body></html>';
  }

  destroy() {
    window.removeEventListener('message', this.onMessage);
    this.frame.remove();
    this.stage = 'closed';
    for (const p of Object.values(this.pending)) if (p && p.reject) p.reject(new Error('cancelled'));
    this.pending = {};
  }

  on(type, fn) { (this.listeners[type] ||= []).push(fn); }
  emit(type, data) { for (const fn of this.listeners[type] || []) fn(data); }

  send(msg, transfer) {
    this.frame.contentWindow.postMessage({ target: TARGET, ...msg }, '*', transfer || []);
  }

  settle(key, ok, value) {
    const p = this.pending[key];
    if (!p) return false;
    delete this.pending[key];
    clearTimeout(p.timer);
    ok ? p.resolve(value) : p.reject(value);
    return true;
  }

  wait(key, ms, what) {
    return new Promise((resolve, reject) => {
      const entry = { resolve, reject };
      // The timer may only end the wait it was started for. A long export asks for thousands of
      // frames under the same key, and an old timer must not end a later frame's wait.
      entry.timer = setTimeout(() => { if (this.pending[key] === entry) this.settle(key, false, new Error(`${what} took too long.`)); }, ms);
      this.pending[key] = entry;
    });
  }

  async receive(ev) {
    if (ev.source !== this.frame.contentWindow || !ev.data || ev.data.source !== TARGET) return;
    const m = ev.data;
    switch (m.type) {
      case 'hello':
        this.stage = 'runtime';
        this.send({ type: 'runtime', code: `${this.parts.runtime}\n//# sourceURL=reelwright-runtime.js` });
        break;
      case 'boot': {
        this.stage = 'fonts';
        const fonts = await playerFonts();
        this.send({ type: 'init', fonts }, fonts.map((f) => f.data));
        break;
      }
      case 'ready': this.stage = 'ready'; this.settle('ready', true, m); break;
      case 'blocked': if (this.stage !== 'ready') this.blocked.push(`${m.directive} ${m.uri}`.trim()); break;
      case 'loaded': this.meta = m; this.settle('load', true, m); this.emit('loaded', m); break;
      case 'checked': this.settle('check', true, m); break;
      case 'frame': this.settle('frame', true, m.data); break;
      case 'error': {
        if (m.phase === 'start') { this.settle('ready', false, new Error(`The preview did not start: ${m.message}`)); break; }
        const err = Object.assign(new Error(m.message), { phase: m.phase, line: m.line, at: m.at });
        const handled = (m.phase === 'load' && this.settle('load', false, err)) || (m.phase === 'frame' && this.settle('frame', false, err));
        if (!handled) this.emit('error', err);
        break;
      }
      case 'time': this.emit('time', m.t); break;
      case 'ended': this.emit('ended'); break;
      default: break;
    }
  }

  /** Load a composition. Resolves with { duration, fps, width, height, frames }. */
  async load(code, assets = [], at = 0, beats = []) {
    await this.ready;
    this.meta = null;
    const wait = this.wait('load', 20000, 'Loading the scene');
    this.send({ type: 'load', code, assets, at, beats }, assets.map((a) => a.bitmap));
    return wait;
  }

  /** Render a spread of frames to find errors anywhere on the timeline. */
  async check(samples = 16) {
    const wait = this.wait('check', 30000, 'Checking the scene');
    this.send({ type: 'check', samples });
    return wait;
  }

  play(loop = true) { this.send({ type: 'play', loop }); }
  pause() { this.send({ type: 'pause' }); }
  seek(t) { this.send({ type: 'seek', t }); }
  guides(on) { this.send({ type: 'guides', on }); }

  /** One exact frame as encoded image bytes (ArrayBuffer). */
  async renderFrame(index, format = 'image/jpeg', quality = 0.95) {
    const wait = this.wait('frame', 30000, `Rendering frame ${index}`);
    this.send({ type: 'frame', index, format, quality });
    return wait;
  }
}

/** Turn image assets into bitmaps the player can draw. `read(name)` returns the bytes. */
export async function loadBitmaps(assets, read) {
  const out = [];
  for (const a of assets.filter((x) => x.kind === 'image')) {
    try {
      const bytes = await read(a.name);
      const bitmap = await createImageBitmap(new Blob([bytes]));
      out.push({ name: a.name, bitmap });
    } catch (_) {
      // An unreadable image is simply not available to the composition.
    }
  }
  return out;
}
