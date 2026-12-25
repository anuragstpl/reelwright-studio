// Sample for the Map journey style: a route draws itself across a map, one stop at a time.

const STOPS = [
  { at: 1.8, x: 0.26, y: 0.76, name: 'Harbour town', line: 'Land at nine. Coffee on the quay.', tag: 'START' },
  { at: 5.4, x: 0.64, y: 0.6, name: 'Tea hills', line: 'Two hours up on the morning train.', tag: 'DAY 1' },
  { at: 9.0, x: 0.4, y: 0.34, name: 'The falls', line: 'Swim before the buses arrive.', tag: 'DAY 2' },
  { at: 12.6, x: 0.78, y: 0.22, name: 'Lighthouse beach', line: 'Sunset, then the night ferry home.', tag: 'END' },
];
const COAST = [[0.08, 0.8], [0.16, 0.5], [0.28, 0.2], [0.55, 0.05], [0.9, 0.08], [0.97, 0.34], [0.8, 0.7], [0.52, 0.93], [0.24, 0.97]];
const HILLS = [[0.52, 0.5, 1], [0.6, 0.44, 1.3], [0.72, 0.47, 0.9], [0.47, 0.6, 0.8], [0.3, 0.5, 0.7]];
const SEA = '#0b4f6c', LAND = '#f2e3bc', ROUTE = '#e8553d', INK = '#12303d';
const LEG = 1.6;

defineComposition({
  duration: 18.0,

  render(ctx, t, api) {
    const { safe, ease, prog, clamp, lerp } = api;
    api.fill(ctx, [SEA, '#083a50']);
    ctx.strokeStyle = api.rgba('#ffffff', 0.08);
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (let r = 0; r < 14; r++) for (let c = 0; c < 5; c++) {
      const x = c * 250 + (r % 2) * 120 + Math.sin(t * 0.6 + r) * 14, y = 120 + r * 136;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 30, y - 18, x + 60, y); ctx.stroke();
    }

    const M = { x: safe.x, y: safe.y + 200, w: safe.w, h: 760 };
    const P = (fx, fy) => [M.x + fx * M.w, M.y + fy * M.h];
    const cur = STOPS.reduce((a, s, i) => (t >= s.at ? i : a), -1);

    api.text(ctx, '48 HOURS ON THE ISLAND', safe.cx, safe.y + 80, { size: 92, family: api.FONTS.impact, color: '#ffffff', alpha: ease.outCubic(prog(t, 0.1, 0.5)), maxLines: 1, letterSpacing: 2 });

    // The island.
    const grow = clamp(ease.outBack(prog(t, 0.3, 0.8)));
    ctx.save();
    ctx.translate(M.x + M.w / 2, M.y + M.h / 2);
    ctx.scale(lerp(0.6, 1, grow), lerp(0.6, 1, grow));
    ctx.translate(-(M.x + M.w / 2), -(M.y + M.h / 2));
    ctx.globalAlpha = clamp(prog(t, 0.3, 0.3));
    const blob = (pad, color) => {
      const pts = COAST.map(([fx, fy]) => P(0.5 + (fx - 0.5) * pad, 0.5 + (fy - 0.5) * pad));
      const mid = (i) => { const a = pts[i % pts.length], b = pts[(i + 1) % pts.length]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
      ctx.beginPath();
      ctx.moveTo(...mid(0));
      for (let i = 1; i <= pts.length; i++) ctx.quadraticCurveTo(...pts[i % pts.length], ...mid(i));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };
    blob(1.1, api.rgba('#7fd1e0', 0.3));
    blob(1, LAND);
    HILLS.forEach(([fx, fy, s]) => {
      const [x, y] = P(fx, fy);
      ctx.fillStyle = '#8fb573';
      ctx.beginPath(); ctx.moveTo(x - 50 * s, y + 26 * s); ctx.quadraticCurveTo(x, y - 70 * s, x + 50 * s, y + 26 * s); ctx.closePath(); ctx.fill();
    });
    ctx.restore();

    // The route so far.
    const leg = (i, u) => {
      const a = P(STOPS[i].x, STOPS[i].y), b = P(STOPS[i + 1].x, STOPS[i + 1].y), side = i % 2 ? -1 : 1;
      const cx = (a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.22 * side, cy = (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.22 * side;
      const v = 1 - u;
      return [v * v * a[0] + 2 * u * v * cx + u * u * b[0], v * v * a[1] + 2 * u * v * cy + u * u * b[1]];
    };
    let head = null;
    ctx.strokeStyle = ROUTE;
    ctx.lineWidth = 12;
    ctx.setLineDash([4, 26]);
    for (let i = 0; i < STOPS.length - 1; i++) {
      const u = ease.inOutCubic(prog(t, STOPS[i + 1].at - LEG, LEG));
      if (u <= 0) break;
      ctx.beginPath();
      for (let s = 0; s <= 40; s++) { const q = leg(i, (s / 40) * u); if (s === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }
      ctx.stroke();
      if (u < 1) head = leg(i, u);
    }
    ctx.setLineDash([]);

    // Pins.
    STOPS.forEach((s, i) => {
      const k = clamp(ease.outBack(prog(t, s.at - 0.05, 0.45)));
      if (k <= 0) return;
      const [x, y] = P(s.x, s.y), on = i === cur;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k * (on ? 1.2 : 0.9), k * (on ? 1.2 : 0.9));
      api.shadow(ctx, 'rgba(0,0,0,0.3)', 16, 0, 8);
      ctx.fillStyle = on ? ROUTE : INK;
      ctx.beginPath(); ctx.arc(0, -52, 34, Math.PI * 0.85, Math.PI * 0.15); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      api.noShadow(ctx);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, -52, 13, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });
    if (head) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(head[0], head[1], 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ROUTE;
      ctx.beginPath(); ctx.arc(head[0], head[1], 11, 0, Math.PI * 2); ctx.fill();
    }

    // The card for the stop we are at.
    if (cur >= 0 && t < 16.2) {
      const s = STOPS[cur], k = ease.outCubic(prog(t, s.at, 0.45));
      const y = safe.y + 1010 + (1 - k) * 80;
      ctx.save();
      ctx.globalAlpha = k * (1 - ease.inCubic(prog(t, 15.9, 0.3)));
      api.shadow(ctx, 'rgba(0,0,0,0.35)', 40, 0, 18);
      ctx.fillStyle = '#fffaf0';
      api.rrect(ctx, safe.x, y, safe.w, 290, 40); ctx.fill();
      api.noShadow(ctx);
      ctx.fillStyle = ROUTE;
      api.rrect(ctx, safe.x + 40, y + 36, 170, 54, 27); ctx.fill();
      api.text(ctx, s.tag, safe.x + 125, y + 64, { size: 30, weight: 800, color: '#ffffff', letterSpacing: 3, shrink: false });
      api.text(ctx, `${cur + 1} / ${STOPS.length}`, safe.x + safe.w - 40, y + 64, { size: 34, family: api.FONTS.mono, weight: 500, color: api.rgba(INK, 0.5), align: 'right', shrink: false });
      api.text(ctx, s.name, safe.x + 40, y + 152, { size: 84, weight: 900, color: INK, align: 'left', maxW: safe.w - 80, maxLines: 1 });
      api.text(ctx, s.line, safe.x + 40, y + 234, { size: 46, weight: 500, color: api.rgba(INK, 0.75), align: 'left', maxW: safe.w - 80, maxLines: 1 });
      ctx.restore();
    }
    if (t >= 16.2) {
      const k = ease.outBack(prog(t, 16.25, 0.5));
      api.text(ctx, 'SAVE THIS ROUTE', safe.cx, safe.y + 1110, { size: 150, family: api.FONTS.impact, color: '#ffffff', alpha: clamp(k), maxLines: 1 });
      api.text(ctx, 'Four stops. Two nights. One ferry.', safe.cx, safe.y + 1226, { size: 50, weight: 600, color: api.rgba('#ffffff', 0.85), alpha: ease.outCubic(prog(t, 16.7, 0.4)) });
    }
  },
});
