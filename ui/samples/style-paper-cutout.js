// Sample for the Paper cutout style: "Why is the sky blue?"
// Cut-paper shapes with hard shadows, moved in small stop-motion steps.

const P = { sky: '#bfe3f2', deep: '#6fb7e6', grass: '#8fd18a', hill: '#6fbf79', sun: '#ffcf5c', coral: '#ff8a73', plum: '#7a5c9e', cream: '#fff6e5', ink: '#2b2440' };
const RAINBOW = ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#9775fa'];

const BEATS = [
  { start: 0.0, end: 3.0, title: 'Why is the sky blue?', tag: '' },
  { start: 3.0, end: 6.4, title: 'Sunlight is every colour', tag: 'all mixed together' },
  { start: 6.4, end: 9.8, title: 'Air bounces blue the most', tag: 'boing! boing!' },
  { start: 9.8, end: 12.6, title: 'So blue comes from everywhere', tag: 'look up!' },
];

defineComposition({
  duration: 12.6,

  setup(api) {
    const r = api.rng('paper');
    // A wobbly paper circle: points on a ring, each nudged a little, fixed for the whole short.
    const blob = (n, seed) => Array.from({ length: n }, (_, i) => ({ a: (i / n) * Math.PI * 2, k: 1 + (api.rand(seed + i) - 0.5) * 0.09 }));
    return {
      sun: blob(18, 'sun'), guy: blob(14, 'guy'),
      bits: Array.from({ length: 34 }, () => ({ x: r(), y: r(), a: r() * 6.28, s: 0.7 + r() * 0.8 })),
      clouds: [{ x: 0.2, y: 0.3, s: 1 }, { x: 0.75, y: 0.22, s: 0.8 }],
    };
  },

  render(ctx, t, api, state) {
    const { W, H, safe, ease, prog, clamp, lerp } = api;
    const ts = Math.floor(t * 12) / 12;                 // stop-motion clock for objects
    const jig = (i) => (api.rand(Math.floor(t * 6) * 31 + i) - 0.5) * 0.04; // paper wobble
    const paper = () => api.shadow(ctx, 'rgba(43,36,64,0.28)', 0, 8, 10);
    const bi = Math.max(0, BEATS.findIndex((b) => t >= b.start && t < b.end));
    const b = BEATS[bi];
    const blueness = api.smooth(prog(ts, 9.8, 1.2));

    // Sky sheet, then two hills with wavy tops.
    api.fill(ctx, api.mix(P.sky, P.deep, blueness));
    const hill = (base, amp, color, phase) => {
      ctx.save(); paper();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 40) ctx.lineTo(x, base + Math.sin(x / 190 + phase) * amp + (api.rand(x + phase * 100) - 0.5) * 10);
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      ctx.restore();
    };

    // The sun peeks over the back hill, then climbs.
    const rise = ease.outBack(prog(ts, 0.3, 0.9));
    const sx = W * 0.68, sy = lerp(H * 0.72, H * 0.5, rise) - 60 * prog(ts, 3, 3);
    const ray = prog(ts, 3.2, 0.8);
    if (ray > 0 && bi >= 1) {
      // Light as strips of every colour fanning out of the sun.
      RAINBOW.forEach((col, i) => {
        const ang = Math.PI * 0.72 + i * 0.13 + jig(i + 40);
        const len = 1300 * ease.outCubic(clamp(ray * 1.4 - i * 0.06));
        ctx.save(); paper();
        ctx.translate(sx, sy); ctx.rotate(ang);
        ctx.fillStyle = col; ctx.fillRect(120, -24, len, 48);
        ctx.restore();
      });
    }
    ctx.save(); paper();
    ctx.translate(sx, sy); ctx.rotate(jig(1) * 2);
    ctx.fillStyle = P.sun;
    ctx.beginPath();
    for (const p of state.sun) ctx.lineTo(Math.cos(p.a) * 170 * p.k, Math.sin(p.a) * 170 * p.k);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    face(sx, sy, 1.15, { x: -0.5, y: 0.5 }, bi === 0 ? 'smile' : 'wow');

    hill(H * 0.74, 46, P.hill, 0.6);

    // Blue paper bits bounce around the sky; the other colours fall straight through.
    const bounce = prog(ts, 6.6, 0.6);
    if (bounce > 0) {
      state.bits.forEach((bit, i) => {
        const k = clamp(bounce * 1.5 - i * 0.02);
        if (k <= 0) return;
        const wob = Math.floor(ts * 4 + i) % 4;
        const x = (bit.x + [0, 0.05, -0.03, 0.04][wob]) * W, y = (0.06 + bit.y * 0.56 + [0, -0.03, 0.02, -0.01][wob]) * H;
        ctx.save(); paper();
        ctx.translate(x, y); ctx.rotate(bit.a + ts * 2 + jig(i)); ctx.scale(k * bit.s, k * bit.s);
        ctx.fillStyle = i % 5 === 0 ? '#9fd3ff' : '#4dabf7';
        ctx.beginPath(); ctx.moveTo(-22, -16); ctx.lineTo(24, -10); ctx.lineTo(14, 20); ctx.lineTo(-18, 14); ctx.closePath(); ctx.fill();
        ctx.restore();
      });
    }

    // Clouds drift in steps.
    for (const [i, c] of state.clouds.entries()) {
      ctx.save(); paper();
      ctx.translate(((c.x + ts * 0.012 * (i + 1)) % 1.2 - 0.1) * W, c.y * H); ctx.scale(c.s, c.s); ctx.rotate(jig(i + 9));
      ctx.fillStyle = P.cream;
      for (const [dx, dy, r] of [[0, 0, 64], [74, -22, 82], [156, 0, 66], [80, 22, 70]]) { ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }

    hill(H * 0.83, 34, P.grass, 2.1);

    // The little guy on the front hill looks at whatever is happening.
    const gx = W * 0.27, gy = H * 0.8 + Math.sin(ts * 3) * 6;
    const hop = bi === 3 ? Math.abs(Math.sin(ts * 5)) * 46 : 0;
    ctx.save(); paper();
    ctx.translate(gx, gy - hop); ctx.rotate(jig(3) * 2);
    ctx.fillStyle = P.coral;
    ctx.beginPath();
    for (const p of state.guy) ctx.lineTo(Math.cos(p.a) * 120 * p.k, Math.sin(p.a) * 150 * p.k);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = P.coral; ctx.lineWidth = 26; ctx.lineCap = 'round';
    const wave = bi === 3 ? Math.sin(ts * 9) * 0.5 : 0;
    ctx.beginPath(); ctx.moveTo(gx + 96, gy - hop - 20); ctx.lineTo(gx + 96 + Math.cos(-1 + wave) * 110, gy - hop - 20 + Math.sin(-1 + wave) * 110); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(gx - 96, gy - hop + 10); ctx.lineTo(gx - 150, gy - hop + 90); ctx.stroke();
    ctx.restore();
    face(gx, gy - hop - 30, 1, bi >= 2 ? { x: 0.2, y: -0.8 } : { x: 0.7, y: -0.5 }, bi === 3 ? 'wow' : 'smile');

    // Title, tilted, cream with an ink outline; a hand-written tag under it.
    const tk = ease.outBounce(prog(t, b.start + 0.1, 0.7));
    ctx.save();
    ctx.translate(safe.cx, safe.y + 200 - (1 - tk) * 500);
    ctx.rotate(-0.045 + (bi % 2) * 0.08);
    api.text(ctx, b.title, 0, 0, { size: 138, family: api.FONTS.round, weight: 700, color: P.cream, stroke: P.ink, strokeWidth: 18, maxW: safe.w - 20, maxLines: 2, lineHeight: 1.06 });
    ctx.restore();
    if (b.tag) {
      const k = api.spring(prog(t, b.start + 0.9, 0.5), 0.6);
      ctx.save(); paper();
      ctx.translate(safe.cx + 150, safe.y + 470); ctx.rotate(0.06); ctx.scale(k, k);
      api.font(ctx, 72, api.FONTS.hand, 700);
      const w = ctx.measureText(b.tag).width + 70;
      ctx.fillStyle = P.cream; api.rrect(ctx, -w / 2, -52, w, 104, 12); ctx.fill();
      api.noShadow(ctx);
      api.text(ctx, b.tag, 0, 2, { size: 72, family: api.FONTS.hand, weight: 700, color: P.ink, shrink: false });
      ctx.restore();
    }
    api.grain(ctx, t, 0.1);

    // Googly eyes and a mouth. `look` is where the pupils point (-1..1).
    function face(x, y, s, look, mood) {
      ctx.save();
      ctx.translate(x, y); ctx.scale(s, s);
      for (const ex of [-34, 34]) {
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex, 0, 26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = P.ink; ctx.beginPath(); ctx.arc(ex + look.x * 11, look.y * 11, 11, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = P.ink; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath();
      if (mood === 'wow') { ctx.fillStyle = P.ink; ctx.arc(0, 52, 15, 0, Math.PI * 2); ctx.fill(); } else { ctx.arc(0, 36, 26, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
      ctx.restore();
    }
  },
});
