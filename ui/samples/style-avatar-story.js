// Sample for the Blocky avatar story style: two blocky players, one obstacle course and a narrator.
//
// Everything you are likely to change is in STORY. Times there are counted in beats: 2.5 means
// half-way through the third beat of the script. When a voice-over makes a beat longer, the action
// in that beat slows down with it, so picture and voice stay together.

const STORY = {
  title: 'THE NEW PLAYER',
  ending: ['SLOW IS SMOOTH.', 'SMOOTH IS FAST.'],
  // Used when the short has no script of its own: the narrator's line for each beat and its length.
  lines: [
    ['A new player joined the hardest obby in the game.', 4.4],
    ['Blaze, the top player, laughed. Too slow, rookie!', 4.0],
    ['Blaze sprinted ahead, jumped too far, and fell in the lava.', 4.6],
    ['The rookie took one jump at a time. Slow, but never down.', 5.0],
    ['At the finish, the rookie turned back and waited for Blaze.', 4.6],
    ['Slow is smooth. Smooth is fast.', 3.4],
  ],
  // Players. `at` is where they start (x along the course, y of the ground under them).
  // moves: walk or jump to x (and y), `sink` to fall in the lava, warp to reappear, face to turn round.
  cast: {
    rookie: {
      name: 'new_player_07', skin: '#f2c79b', shirt: '#94a3b8', legs: '#475569', hair: '#6b4423', extra: '',
      at: [300, 1180], face: 1,
      moves: [
        { a: 3.0, b: 3.1, type: 'walk', x: 560 }, { a: 3.12, b: 3.24, type: 'jump', x: 850 },
        { a: 3.36, b: 3.48, type: 'jump', x: 1180, y: 1100 }, { a: 3.6, b: 3.72, type: 'jump', x: 1490, y: 1180 },
        { a: 3.84, b: 3.96, type: 'jump', x: 1850, y: 1120 }, { a: 4.06, b: 4.18, type: 'jump', x: 2230, y: 1180 },
        { a: 4.2, b: 4.4, type: 'walk', x: 2560 }, { a: 4.45, type: 'face', face: -1 },
      ],
      emotes: [{ a: 1.0, b: 1.35, type: 'wave' }, { a: 4.5, b: 4.95, type: 'wave' }, { a: 5.0, b: 6.0, type: 'cheer' }],
      says: [{ a: 1.02, b: 1.4, text: 'Hi!' }, { a: 4.5, b: 4.95, text: 'You can do it!' }],
    },
    blaze: {
      name: 'xX_Blaze_Xx', skin: '#f2c79b', shirt: '#7c3aed', legs: '#1f2937', hair: '#111827', extra: 'crown',
      at: [520, 1180], face: -1,
      moves: [
        { a: 2.0, b: 2.1, type: 'walk', x: 580 }, { a: 2.1, b: 2.22, type: 'jump', x: 850 },
        { a: 2.24, b: 2.36, type: 'jump', x: 1180, y: 1100 }, { a: 2.38, b: 2.6, type: 'jump', x: 1660, y: 1560, sink: true },
        { a: 2.85, type: 'warp', x: 60, y: 1180, face: 1 },
        { a: 4.0, b: 4.08, type: 'walk', x: 560 }, { a: 4.1, b: 4.2, type: 'jump', x: 850 },
        { a: 4.26, b: 4.36, type: 'jump', x: 1180, y: 1100 }, { a: 4.42, b: 4.52, type: 'jump', x: 1490, y: 1180 },
        { a: 4.58, b: 4.68, type: 'jump', x: 1850, y: 1120 }, { a: 4.74, b: 4.84, type: 'jump', x: 2230, y: 1180 },
        { a: 4.86, b: 4.98, type: 'walk', x: 2340 },
      ],
      emotes: [{ a: 1.1, b: 1.9, type: 'laugh' }, { a: 2.88, b: 3.4, type: 'dizzy' }, { a: 5.0, b: 6.0, type: 'cheer' }],
      says: [{ a: 1.45, b: 1.95, text: 'Too slow, rookie!' }, { a: 2.92, b: 3.4, text: 'That was lag.' }],
    },
  },
  // Platforms: left edge, top, width, colour. The finish arch stands on the last one.
  platforms: [[-300, 1180, 940, '#22c55e'], [770, 1180, 170, '#3b82f6'], [1095, 1100, 170, '#f59e0b'], [1450, 1180, 80, '#ef4444'], [1765, 1120, 170, '#3b82f6'], [2110, 1180, 1100, '#facc15']],
  arch: 2440,
  // Where the left edge of the camera is, in beats.
  camera: [[0, -80], [2.05, -80], [2.5, 900], [2.75, 900], [2.95, -80], [3.05, -80], [3.3, 420], [3.95, 1350], [4.4, 1790], [6, 1790]],
};

const DEPTH = [16, -12], LAVA = 1385, ZOOM = 1.3;   // ZOOM enlarges the course and the players

// A flat shape pushed back into the screen, so its top and right sides show. Points go clockwise.
function prism(ctx, api, pts, color) {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const nx = b[1] - a[1], ny = a[0] - b[0];
    if (nx * DEPTH[0] + ny * DEPTH[1] <= 0) continue;
    const up = ny < -Math.abs(nx);
    ctx.fillStyle = api.mix(color, up ? '#ffffff' : '#000000', up ? 0.24 : 0.3);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(b[0] + DEPTH[0], b[1] + DEPTH[1]); ctx.lineTo(a[0] + DEPTH[0], a[1] + DEPTH[1]); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = color;
  ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill();
}
// A w x h block hanging from the middle of its top edge and swung by `ang` (positive swings to the right).
const slab = (cx, top, w, h, ang = 0) => {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(([x, y]) => [cx + x * c + y * s, top - x * s + y * c]);
};

// One player, feet at x,y.
function avatar(ctx, api, who, x, y, o) {
  const { face = 1, walk = 0, stride = 0, air = 0, emote = '', t = 0, pop = 1 } = o;
  const hop = emote === 'laugh' ? Math.abs(Math.sin(t * 16)) * 14 : emote === 'cheer' ? Math.abs(Math.sin(t * 8)) * 70 : 0;
  const swing = Math.sin(walk) * 0.6 * stride;
  let left = swing, right = -swing;
  if (air > 0) { left = -2.4 * air; right = 2.4 * air; }
  if (emote === 'cheer') { left = -2.6 - Math.sin(t * 18) * 0.25; right = 2.6 + Math.sin(t * 18) * 0.25; }
  if (emote === 'wave') right = 2.4 + Math.sin(t * 16) * 0.35;
  if (emote === 'laugh') { left = -0.5; right = 0.5; }
  ctx.save();
  ctx.translate(x, y - hop);
  ctx.scale(face * pop, pop);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(8, hop + 2, 80, 12, 0, 0, Math.PI * 2); ctx.fill();
  prism(ctx, api, slab(-27, -100, 46, 100, swing - air * 0.4), who.legs);
  prism(ctx, api, slab(27, -100, 46, 100, -swing + air * 0.4), who.legs);
  ctx.rotate(emote === 'dizzy' ? Math.sin(t * 12) * 0.1 : 0);
  prism(ctx, api, slab(0, -216, 104, 118), who.shirt);
  for (const [sx, ang] of [[-73, left], [73, right]]) {
    prism(ctx, api, slab(sx, -214, 38, 106, ang), who.skin);
    prism(ctx, api, slab(sx, -214, 38, 44, ang), who.shirt);
  }
  // Head, hair, face and anything worn on top.
  const hx = -44, hy = -308;
  ctx.fillStyle = api.mix(who.skin, '#000000', 0.28);
  api.rrect(ctx, hx + DEPTH[0], hy + DEPTH[1], 88, 88, 18); ctx.fill();
  ctx.fillStyle = who.skin;
  api.rrect(ctx, hx, hy, 88, 88, 18); ctx.fill();
  prism(ctx, api, slab(0, hy - 8, 96, 28), who.hair);
  ctx.fillStyle = '#1f2937';
  if (emote === 'dizzy') {
    ctx.lineWidth = 6; ctx.strokeStyle = '#1f2937';
    for (const ex of [-14, 30]) { ctx.beginPath(); ctx.moveTo(ex - 9, hy + 36); ctx.lineTo(ex + 9, hy + 54); ctx.moveTo(ex + 9, hy + 36); ctx.lineTo(ex - 9, hy + 54); ctx.stroke(); }
  } else {
    for (const ex of [-14, 30]) { api.rrect(ctx, ex - 6, hy + 34, 12, 22, 5); ctx.fill(); }
  }
  ctx.beginPath();
  if (emote === 'laugh' || emote === 'cheer') { ctx.arc(8, hy + 64, 15, 0, Math.PI); ctx.fill(); }
  else { ctx.lineWidth = 6; ctx.strokeStyle = '#1f2937'; ctx.lineCap = 'round'; ctx.arc(8, hy + 60, 14, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); }
  if (who.extra === 'crown') {
    const b = hy - 8;
    prism(ctx, api, [[-36, b], [-36, b - 40], [-18, b - 22], [0, b - 46], [18, b - 22], [36, b - 40], [36, b]], '#facc15');
  }
  ctx.restore();
  api.text(ctx, who.name, x, y - hop - 372 - (who.extra ? 34 : 0), { size: 30, weight: 700, color: '#ffffff', stroke: '#0f172a', strokeWidth: 8, shrink: false });
}

// Where a player is at time t, from the list of moves.
function follow(who, T, t) {
  let [x, y] = who.at, face = who.face, mode = 'idle', k = 0, hidden = false, born = -9;
  for (const m of who.moves) {
    const a = T(m.a), b = T(m.b === undefined ? m.a : m.b);
    if (t < a) break;
    if (m.type === 'warp') { x = m.x; y = m.y; face = m.face || face; hidden = false; born = a; continue; }
    if (m.type === 'face') { face = m.face; continue; }
    const ty = m.y === undefined ? y : m.y, u = b > a ? Math.min(1, (t - a) / (b - a)) : 1;
    if (m.x !== x) face = m.x > x ? 1 : -1;
    if (u < 1) {
      const lift = m.type === 'jump' ? Math.sin(u * Math.PI) * 150 : 0;
      return { x: x + (m.x - x) * u, y: y + (ty - y) * (m.sink ? u * u : u) - lift, face, mode: m.type, k: u, hidden, born };
    }
    x = m.x; y = ty; hidden = !!m.sink;
  }
  return { x, y, face, mode, k, hidden, born };
}
const during = (list, T, t) => (list || []).find((e) => t >= T(e.a) && t < T(e.b));

defineComposition({
  duration: ({ beats }) => (beats.length === STORY.lines.length ? beats[beats.length - 1].end : STORY.lines.reduce((sum, l) => sum + l[1], 0)),

  setup(api) {
    // Beat boundaries: from the script when it has the same number of beats, otherwise from STORY.lines.
    const own = api.beats.length === STORY.lines.length;
    const B = own ? [...api.beats.map((b) => b.start), api.beats[api.beats.length - 1].end] : STORY.lines.reduce((list, l) => [...list, list[list.length - 1] + l[1]], [0]);
    const cues = STORY.lines.map((l, i) => ({ start: B[i] + 0.1, end: B[i + 1] - 0.1, text: (own && api.beats[i].voice) || l[0] }));
    const r = api.rng('avatar-story');
    return { B, cues, bits: Array.from({ length: 60 }, () => [r() * 1080, r() * 1.5, 0.6 + r(), r() * 6, Math.floor(r() * 5)]) };
  },

  render(ctx, t, api, state) {
    const { W, H, safe, ease, prog, clamp } = api;
    const { B } = state;
    const T = (v) => { const i = Math.min(B.length - 2, Math.max(0, Math.floor(v))); return B[i] + (B[i + 1] - B[i]) * (v - i); };
    let cam = STORY.camera[0][1];
    for (let i = 1; i < STORY.camera.length; i++) {
      const a = T(STORY.camera[i - 1][0]), b = T(STORY.camera[i][0]);
      if (t <= a) break;
      cam = STORY.camera[i - 1][1] + (STORY.camera[i][1] - STORY.camera[i - 1][1]) * api.smooth(b > a ? (t - a) / (b - a) : 1);
    }

    // Sky, clouds and far-off blocks.
    api.fill(ctx, ['#3b9dff', '#c7e8ff']);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (const [cx, cy, s] of [[150, 420, 1], [640, 620, 0.8], [1000, 380, 1.1], [1500, 560, 0.9]]) {
      const x = (((cx - cam * 0.1 + t * 10) % 1500) + 1500) % 1500 - 200;
      ctx.fillRect(x, cy, 230 * s, 60 * s); ctx.fillRect(x + 50 * s, cy - 40 * s, 120 * s, 40 * s);
    }
    for (const [bx, by, bw, bh] of [[200, 820, 150, 90], [760, 700, 110, 70], [1300, 860, 180, 110], [1900, 740, 120, 80], [2500, 840, 160, 100]]) {
      prism(ctx, api, slab(bx - cam * 0.3 + bw / 2, by, bw, bh), '#9bcdf7');
    }

    // From here on the course is drawn enlarged, about the middle of the ground line.
    ctx.save();
    ctx.translate(W / 2, 1180); ctx.scale(ZOOM, ZOOM); ctx.translate(-W / 2, -1180);
    const view = [W / 2 - (W / 2 - safe.x) / ZOOM, W / 2 + (safe.x + safe.w - W / 2) / ZOOM];

    // Lava under everything.
    ctx.fillStyle = api.linear(ctx, 0, LAVA - 260, 0, LAVA, ['rgba(255,122,24,0)', 'rgba(255,122,24,0.35)']);
    ctx.fillRect(-200, LAVA - 260, W + 400, 260);
    ctx.fillStyle = api.linear(ctx, 0, LAVA, 0, H, ['#ff8a1f', '#c81d11']);
    ctx.beginPath(); ctx.moveTo(-200, H + 400);
    for (let x = -200; x <= W + 200; x += 40) ctx.lineTo(x, LAVA + Math.sin((x + cam) / 90 + t * 2) * 10);
    ctx.lineTo(W + 200, H + 400); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 9; i++) {
      const k = (t * 0.5 + i * 0.37) % 1;
      ctx.beginPath(); ctx.arc((((i * 260 - cam) % 1300) + 1300) % 1300 - 100, LAVA + 60 + (i % 3) * 70 - k * 30, 14 * Math.sin(k * Math.PI), 0, Math.PI * 2); ctx.fill();
    }

    // The course and the finish arch.
    for (const [px, top, w, color] of STORY.platforms) {
      prism(ctx, api, slab(px - cam + w / 2, top, w, 74), color);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(px - cam, top, w, 8);
    }
    const ax = STORY.arch - cam, atop = 1180 - 380;
    if (ax < W + 300) {
      prism(ctx, api, slab(ax, atop, 26, 380), '#e2e8f0');
      prism(ctx, api, slab(ax + 240, atop, 26, 380), '#e2e8f0');
      prism(ctx, api, slab(ax + 120, atop - 20, 300, 80), '#f8fafc');
      ctx.fillStyle = '#0f172a';
      for (let i = 0; i < 15; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) ctx.fillRect(ax - 30 + i * 20, atop - 20 + j * 20, 20, 20);
    }

    // The players, their chat bubbles, and what happens when one of them lands in the lava.
    let stageX = 0;
    for (const [id, who] of Object.entries(STORY.cast)) {
      const p = follow(who, T, t), sx = p.x - cam;
      if (id === 'rookie') stageX = p.x;
      for (const m of who.moves) {
        const k = m.sink ? (t - T(m.b)) / 0.7 : -1;
        if (k < 0 || k > 1) continue;
        ctx.fillStyle = api.rgba('#ffd166', 1 - k);
        for (let i = 0; i < 12; i++) ctx.fillRect(m.x - cam + Math.cos(i * 0.52 + 0.2) * 150 * k - 10, LAVA - Math.abs(Math.sin(i * 0.52 + 0.2)) * 260 * Math.sin(k * Math.PI) - 10, 20, 20);
      }
      if (p.hidden || sx < -300 || sx > W + 300) continue;
      const emote = during(who.emotes, T, t);
      const pop = clamp(ease.outBack(clamp((t - p.born) / 0.35)));
      avatar(ctx, api, who, sx, p.y, { face: p.face, walk: p.x / 34, stride: p.mode === 'walk' ? 1 : 0, air: p.mode === 'jump' ? Math.sin(p.k * Math.PI) : 0, emote: emote ? emote.type : '', t, pop: t - p.born < 0.35 ? pop : 1 });
      const say = during(who.says, T, t);
      if (say) {
        const w = api.measure(say.text, 40, api.FONTS.sans, 800) + 56, bx = clamp(sx, view[0] + w / 2, view[1] - w / 2), by = p.y - 470 - (who.extra ? 34 : 0);
        const k = clamp(ease.outBack(clamp((t - T(say.a)) / 0.25)));
        ctx.save();
        ctx.translate(bx, by + 40); ctx.scale(k, k); ctx.translate(-bx, -(by + 40));
        ctx.fillStyle = '#ffffff';
        api.rrect(ctx, bx - w / 2, by - 40, w, 80, 26); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sx - 16, by + 38); ctx.lineTo(sx + 16, by + 38); ctx.lineTo(sx, by + 62); ctx.closePath(); ctx.fill();
        api.text(ctx, say.text, bx, by + 2, { size: 40, weight: 800, color: '#0f172a', shrink: false });
        ctx.restore();
      }
    }

    ctx.restore();

    // Stage counter, title, ending and the narrator's caption.
    const stage = stageX < 700 ? 'STAGE 1 / 3' : stageX < 1700 ? 'STAGE 2 / 3' : stageX < 2200 ? 'STAGE 3 / 3' : 'FINISHED';
    const title = api.fade(t, T(0.03), T(0.85), 0.35, 0.35);
    ctx.save();
    ctx.globalAlpha = (1 - prog(t, T(5) - 0.3, 0.3)) * (1 - title);
    ctx.fillStyle = 'rgba(15,23,42,0.75)';
    api.rrect(ctx, safe.x, safe.y + 20, 300, 72, 36); ctx.fill();
    api.text(ctx, stage, safe.x + 150, safe.y + 58, { size: 36, weight: 800, color: stage === 'FINISHED' ? '#facc15' : '#ffffff', letterSpacing: 2, shrink: false });
    ctx.restore();
    if (title > 0) api.text(ctx, STORY.title, safe.cx, safe.y + 230, { size: 150, family: api.FONTS.impact, color: '#ffffff', stroke: '#0f172a', strokeWidth: 18, alpha: title, maxLines: 2 });
    if (t >= T(5)) {
      for (const [x, delay, speed, phase, c] of state.bits) {
        const k = (t - T(5) - delay) * speed;
        if (k < 0 || k > 3.4) continue;
        ctx.fillStyle = ['#ef4444', '#facc15', '#3b82f6', '#22c55e', '#ffffff'][c];
        ctx.fillRect(x + Math.sin(k * 4 + phase) * 30, 120 + k * 470, 18, 18);
      }
      STORY.ending.forEach((line, i) => {
        const k = clamp(ease.outBack(prog(t, T(5.08) + i * 0.5, 0.45)));
        api.text(ctx, line, safe.cx, safe.y + 110 + i * 130, { size: 120 * k, family: api.FONTS.impact, color: i ? '#facc15' : '#ffffff', stroke: '#0f172a', strokeWidth: 18, maxLines: 1 });
      });
    }
    api.caption(ctx, t, state.cues, { size: 50, color: '#ffffff', hi: '#facc15', bg: 'rgba(15,23,42,0.88)', y: safe.y + safe.h - 20 });
  },
});
