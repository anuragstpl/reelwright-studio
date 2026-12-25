// Sample for the Blocky world style: a blocky climber, and a staircase that arrives one block at a time.

const TW = 150, TH = 88, ZH = 98;                 // on-screen size of one block
const ORIGIN = [609, 1244];                       // screen position of world point 0,0,0
const FIRST = 1.6, STEP = 1.0, BLOCKS = [[0, 0, 0]];
// Nine moves away from the camera, each half a block higher: three up-left, three up-right, three up-left.
for (const [dx, dy] of [[-1, 0], [-1, 0], [-1, 0], [0, -1], [0, -1], [0, -1], [-1, 0], [-1, 0], [-1, 0]]) {
  const p = BLOCKS[BLOCKS.length - 1];
  BLOCKS.push([p[0] + dx, p[1] + dy, p[2] + 0.5]);
}

// A box with its near-bottom corner at x,y,z. Returns the projection so details can be drawn on its faces.
function box(ctx, api, x, y, z, sx, sy, sz, color) {
  const P = (dx, dy, dz) => {
    const wx = x + dx * sx, wy = y + dy * sy;
    return [ORIGIN[0] + (wx - wy) * TW / 2, ORIGIN[1] + (wx + wy) * TH / 2 - (z + dz * sz) * ZH];
  };
  const quad = (pts, fill) => {
    ctx.fillStyle = fill; ctx.strokeStyle = fill; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  quad([P(0, 1, 1), P(1, 1, 1), P(1, 1, 0), P(0, 1, 0)], api.mix(color, '#000000', 0.2));
  quad([P(1, 0, 1), P(1, 1, 1), P(1, 1, 0), P(1, 0, 0)], api.mix(color, '#000000', 0.4));
  quad([P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1)], color);
  return { P, quad };
}

function climber(ctx, api, x, y, z, o) {
  const { squash = 0, cheer = 0 } = o;
  const h = 1 - squash * 0.3, S = 1.3;
  const part = (dx, dy, dz, sx, sy, sz, color) => box(ctx, api, x + dx * S, y + dy * S, z + dz * S * h, sx * S, sy * S, sz * S * h, color);
  // Shadow on the block.
  const c = box(ctx, api, x - 0.3, y - 0.3, z, 0.6, 0.6, 0, 'rgba(0,0,0,0)');
  c.quad([c.P(0, 0, 0), c.P(1, 0, 0), c.P(1, 1, 0), c.P(0, 1, 0)], 'rgba(0,0,0,0.22)');
  part(-0.17, -0.1, 0, 0.15, 0.2, 0.3, '#2b2f4a');
  part(0.02, -0.1, 0, 0.15, 0.2, 0.3, '#2b2f4a');
  part(-0.33, -0.08, 0.32 + cheer * 0.3, 0.12, 0.16, 0.34, '#ffcf9f');
  part(-0.21, -0.13, 0.3, 0.42, 0.26, 0.38, '#3b82f6');
  part(0.21, -0.08, 0.32 + cheer * 0.3, 0.12, 0.16, 0.34, '#ffcf9f');
  const head = part(-0.24, -0.24, 0.68, 0.48, 0.48, 0.42, '#ffcf9f');
  // The face, on the two sides we can see.
  for (const [a, b] of [[0.16, 0.36], [0.62, 0.82]]) {
    head.quad([head.P(a, 1, 0.72), head.P(b, 1, 0.72), head.P(b, 1, 0.42), head.P(a, 1, 0.42)], '#2b2f4a');
  }
  head.quad([head.P(1, 0.3, 0.34), head.P(1, 0.7, 0.34), head.P(1, 0.7, 0.22), head.P(1, 0.3, 0.22)], '#b5654a');
  part(-0.26, -0.26, 1.1, 0.52, 0.52, 0.1, '#5b3a1e');
}

defineComposition({
  duration: 16.0,

  setup(api) {
    const r = api.rng('blocky-confetti');
    return { bits: Array.from({ length: 70 }, () => [r() * 1080, r() * 1.4, 0.5 + r(), r() * 6, Math.floor(r() * 5)]) };
  },

  render(ctx, t, api, state) {
    const { W, safe, ease, prog, clamp, lerp } = api;
    api.fill(ctx, ['#6fbfff', '#dff3ff']);
    // Square clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [cx, cy, s] of [[120, 470, 1], [700, 760, 0.8], [330, 1010, 0.7], [880, 320, 1.1]]) {
      const x = ((cx + t * 14 * s) % 1400) - 160;
      ctx.fillRect(x, cy, 220 * s, 60 * s); ctx.fillRect(x + 50 * s, cy - 40 * s, 110 * s, 40 * s);
    }

    // Where the climber is: on block idx, or part-way through a hop to the next one.
    let idx = 0, hop = 0, landed = -1;
    for (let j = 1; j < BLOCKS.length; j++) {
      const start = FIRST + (j - 1) * STEP + 0.42, k = prog(t, start, 0.38);
      if (k >= 1) { idx = j; hop = 0; landed = start + 0.38; } else if (k > 0) { idx = j - 1; hop = k; }
    }

    // Blocks, farthest first. Each one drops in just before it is needed.
    for (let j = BLOCKS.length - 1; j >= 0; j--) {
      const arrive = j === 0 ? 0.3 : FIRST + (j - 1) * STEP;
      const k = prog(t, arrive, 0.4);
      if (k <= 0) continue;
      const [bx, by, bz] = BLOCKS[j], z = bz + (1 - ease.outBounce(k)) * 5;
      ctx.save();
      ctx.globalAlpha = clamp(k * 3);
      box(ctx, api, bx, by, z, 1, 1, 0.76, '#a8703f');
      box(ctx, api, bx, by, z + 0.76, 1, 1, 0.24, j === BLOCKS.length - 1 ? '#ffd43b' : '#6cc24a');
      ctx.restore();
    }

    // The flag on the last block.
    const top = BLOCKS[BLOCKS.length - 1], flag = clamp(ease.outBack(prog(t, 10.6, 0.5)));
    if (flag > 0) {
      const pole = box(ctx, api, top[0] + 0.1, top[1] + 0.1, top[2] + 1, 0.07, 0.07, 1.5 * flag, '#f1f3f5');
      const a = pole.P(0.5, 0.5, 1), wave = Math.sin(t * 6) * 8;
      ctx.fillStyle = '#e03131';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(a[0] + 84 * flag, a[1] + 26 + wave); ctx.lineTo(a[0], a[1] + 54); ctx.closePath(); ctx.fill();
    }

    // The climber.
    const a = BLOCKS[idx], b = BLOCKS[Math.min(idx + 1, BLOCKS.length - 1)];
    const cheer = t > 10.8 ? Math.abs(Math.sin((t - 10.8) * 5)) * (1 - prog(t, 13.2, 0.6)) : 0;
    climber(ctx, api, lerp(a[0], b[0], hop) + 0.5, lerp(a[1], b[1], hop) + 0.5, lerp(a[2], b[2], hop) + 1 + Math.sin(hop * Math.PI) * 0.9 + cheer * 0.5, {
      squash: landed > 0 && hop === 0 ? 1 - prog(t, landed, 0.2) : 0,
      cheer: t > 10.8 ? 1 : hop > 0 ? 0.6 : 0,
    });

    // Confetti once the top is reached.
    if (t > 10.7) {
      for (const [x, delay, speed, phase, c] of state.bits) {
        const k = (t - 10.7 - delay) * speed;
        if (k < 0 || k > 3.4) continue;
        ctx.fillStyle = ['#e03131', '#ffd43b', '#3b82f6', '#6cc24a', '#ffffff'][c];
        ctx.fillRect(x + Math.sin(k * 4 + phase) * 30, 140 + k * 480, 18, 18);
      }
    }

    // Day counter, title and the point.
    const placed = BLOCKS.filter((_, j) => t >= (j === 0 ? 0.3 : FIRST + (j - 1) * STEP)).length;
    if (t < 11.8) api.text(ctx, `DAY ${Math.max(1, placed)}`, safe.x + safe.w, safe.y + 60, { size: 110, family: api.FONTS.impact, color: '#1f3b63', align: 'right', alpha: prog(t, 1.4, 0.3) * (1 - prog(t, 11.5, 0.3)), shrink: false });
    if (t < 1.7) {
      ctx.fillStyle = api.rgba('#1f3b63', 0.82 * (1 - prog(t, 1.35, 0.3)));
      ctx.fillRect(0, 0, W, 1920);
      api.text(ctx, 'HOW TO BUILD A STAIRCASE', safe.cx, safe.cy - 80, { size: 170, family: api.FONTS.impact, color: '#ffffff', alpha: clamp(ease.outBack(prog(t, 0.05, 0.4))) * (1 - prog(t, 1.35, 0.3)), maxLines: 3 });
    }
    if (t >= 11.8) {
      const k = clamp(ease.outBack(prog(t, 11.85, 0.5)));
      api.text(ctx, 'ONE BLOCK A DAY', safe.cx, safe.y + 1212, { size: 150, family: api.FONTS.impact, color: '#1f3b63', alpha: k, maxLines: 1 });
      api.text(ctx, 'Nobody builds a staircase in one go.', safe.cx, safe.y + 1300, { size: 48, weight: 700, color: '#1f3b63', alpha: ease.outCubic(prog(t, 12.4, 0.4)), maxLines: 1 });
    }
  },
});
