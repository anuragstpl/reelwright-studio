// Sample for the Whiteboard style: "Why the Moon changes shape".
// Everything is drawn by a marker: lines grow along their path, labels are handwriting.

const BLACK = '#1f2328', BLUE = '#1c6dd0', RED = '#d6453d', YELLOW = '#f2b705', GREEN = '#2f9e44';
const END = 19.0;

/** Part of a circle, drawn like a marker would: round ends, a slightly uneven width. */
function arc(ctx, x, y, r, k, color, width, from = -Math.PI / 2) {
  if (k <= 0) return;
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, r, from, from + Math.PI * 2 * Math.min(1, k)); ctx.stroke();
}
function line(ctx, x0, y0, x1, y1, k, color, width) {
  if (k <= 0) return;
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + (x1 - x0) * Math.min(1, k), y0 + (y1 - y0) * Math.min(1, k)); ctx.stroke();
}
function arrow(ctx, x0, y0, x1, y1, k, color, width) {
  line(ctx, x0, y0, x1, y1, k, color, width);
  if (k < 1) return;
  const a = Math.atan2(y1 - y0, x1 - x0);
  line(ctx, x1, y1, x1 - 34 * Math.cos(a - 0.5), y1 - 34 * Math.sin(a - 0.5), 1, color, width);
  line(ctx, x1, y1, x1 - 34 * Math.cos(a + 0.5), y1 - 34 * Math.sin(a + 0.5), 1, color, width);
}

defineComposition({
  duration: END,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, clamp } = api;
    // The board: off-white with a faint grid and a tray shadow at the bottom.
    api.fill(ctx, '#fbfbf7');
    ctx.strokeStyle = 'rgba(40,60,90,0.055)'; ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 90) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 90) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    const hand = (str, x, y, size, color, start, o = {}) => api.words(ctx, str, x, y, { size, family: api.FONTS.hand, weight: 700, color, maxW: safe.w - 20, ...o },
      (i) => { const k = ease.outCubic(api.stagger(i, t, start, 0.09, 0.25)); return { a: k, dy: (1 - k) * 12, rot: (1 - k) * -0.05 }; });

    // Heading with an underline that is drawn after it.
    hand('Why does the Moon change shape?', safe.cx, safe.y + 90, 96, BLACK, 0.2, { maxLines: 2 });
    line(ctx, safe.x + 80, safe.y + 196, safe.x + safe.w - 80, safe.y + 190, ease.inOutCubic(prog(t, 1.5, 0.6)), RED, 9);

    const ex = safe.cx - 40, ey = safe.y + 640, orbit = 300;
    // Sunlight from the right.
    const sun = prog(t, 2.4, 0.5);
    for (let i = 0; i < 5; i++) arrow(ctx, safe.x + safe.w + 60, ey - 280 + i * 140, safe.x + safe.w - 110, ey - 280 + i * 140, clamp(sun * 1.5 - i * 0.12), YELLOW, 9);
    if (t > 3.0) hand('sunlight', safe.x + safe.w - 120, ey - 370, 62, YELLOW, 3.0);

    // Earth, then the Moon's path round it.
    arc(ctx, ex, ey, 74, ease.inOutCubic(prog(t, 4.2, 0.7)), BLUE, 11);
    if (t > 4.9) {
      const k = ease.outCubic(prog(t, 4.9, 0.4));
      ctx.save(); ctx.globalAlpha = k;
      ctx.strokeStyle = GREEN; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ex - 40, ey - 20); ctx.quadraticCurveTo(ex - 6, ey - 52, ex + 26, ey - 22); ctx.quadraticCurveTo(ex + 6, ey + 20, ex - 26, ey + 34); ctx.stroke();
      ctx.restore();
      hand('Earth', ex + 122, ey + 112, 62, BLUE, 5.0);
    }
    ctx.save();
    ctx.setLineDash([22, 22]);
    arc(ctx, ex, ey, orbit, ease.inOutCubic(prog(t, 5.8, 1.1)), '#9aa3ad', 6, 0);
    ctx.restore();

    // Four Moons. Each one is half lit, always on the side facing the Sun.
    const MOONS = [
      { a: 0, label: 'new', at: 7.4, lx: 0, ly: -86 },
      { a: -Math.PI / 2, label: 'half', at: 9.4, lx: 0, ly: -88 },
      { a: Math.PI, label: 'full', at: 11.4, lx: 0, ly: -88 },
      { a: Math.PI / 2, label: 'half', at: 13.4, lx: 112, ly: 40 },
    ];
    MOONS.forEach((m) => {
      if (t < m.at) return;
      const x = ex + Math.cos(m.a) * orbit, y = ey + Math.sin(m.a) * orbit;
      const fillK = ease.outCubic(prog(t, m.at + 0.6, 0.4));
      ctx.save();
      ctx.globalAlpha = fillK;
      ctx.fillStyle = '#3b4047';
      ctx.beginPath(); ctx.arc(x, y, 46, Math.PI / 2, -Math.PI / 2); ctx.fill();
      ctx.fillStyle = '#fff3bf';
      ctx.beginPath(); ctx.arc(x, y, 46, -Math.PI / 2, Math.PI / 2); ctx.fill();
      ctx.restore();
      arc(ctx, x, y, 48, ease.inOutCubic(prog(t, m.at, 0.5)), BLACK, 9);
      hand(m.label, x + m.lx, y + m.ly, 58, BLACK, m.at + 0.7);
      // What we see from Earth: an arrow from Earth to this Moon.
      const k = ease.inOutCubic(prog(t, m.at + 1.0, 0.45));
      const dx = Math.cos(m.a), dy = Math.sin(m.a);
      ctx.save(); ctx.globalAlpha = 0.85;
      arrow(ctx, ex + dx * 96, ey + dy * 96, ex + dx * (orbit - 74), ey + dy * (orbit - 74), k, RED, 6);
      ctx.restore();
    });

    // The point, boxed at the bottom.
    if (t > 15.4) {
      hand('The Moon is always half lit.', safe.cx, safe.y + 1112, 80, BLACK, 15.4);
      hand('We just look at it from a different side.', safe.cx, safe.y + 1214, 56, RED, 16.6, { maxLines: 2, maxW: safe.w - 70 });
      const k = ease.inOutCubic(prog(t, 17.5, 0.7));
      ctx.strokeStyle = BLUE; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const bx = safe.x + 16, by = safe.y + 1052, bw = safe.w - 32, bh = 252, per = 2 * (bw + bh), len = per * k;
      ctx.beginPath(); ctx.moveTo(bx, by);
      const seg = [[bw, 0], [0, bh], [-bw, 0], [0, -bh]];
      let left = len, px = bx, py = by;
      for (const [sx, sy] of seg) {
        const l = Math.abs(sx) + Math.abs(sy), part = Math.min(1, left / l);
        if (part <= 0) break;
        px += sx * part; py += sy * part; ctx.lineTo(px, py); left -= l;
      }
      if (k > 0) ctx.stroke();
    }
    api.grain(ctx, t, 0.025);
  },
});
