// Sample for the Stat reveal style: "1% a day".
// Every figure is computed in the file (1.01^365 and 0.99^365), nothing is invented.

const BG = '#0d1117', GREEN = '#3ddc97', AMBER = '#ffb020', GREY = '#8b95a5', WHITE = '#f2f5f8';
const UP = Math.pow(1.01, 365);     // 37.78...
const DOWN = Math.pow(0.99, 365);   // 0.0255...

const BEATS = [
  { start: 0.0, end: 2.4 },   // hook
  { start: 2.4, end: 7.0 },   // the curve
  { start: 7.0, end: 10.4 },  // better vs worse
  { start: 10.4, end: 12.8 }, // payoff
];

defineComposition({
  duration: 12.8,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, fade, clamp, lerp } = api;
    const F = api.FONTS;
    api.fill(ctx, BG);
    ctx.strokeStyle = api.rgba('#ffffff', 0.05);
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 90) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 90) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    // ---- hook: the figure counts to 1 %
    {
      const b = BEATS[0], a = fade(t, b.start, b.end, 0.01, 0.25);
      if (a > 0) {
        const k = ease.outExpo(prog(t, 0.1, 0.9));
        figure(`${(1 * k).toFixed(k < 1 ? 1 : 0)}`, '%', safe.cx, safe.cy - 120, 360, GREEN, a);
        api.text(ctx, 'better, every day', safe.cx, safe.cy + 130, { size: 68, weight: 700, color: WHITE, alpha: a * prog(t, 0.7, 0.3), shrink: false });
        api.text(ctx, 'What does a year of that add up to?', safe.cx, safe.cy + 250, { size: 46, weight: 500, color: GREY, alpha: a * prog(t, 1.2, 0.3), shrink: false });
      }
    }

    // ---- the curve: 365 days of compounding, drawn left to right
    {
      const b = BEATS[1], a = fade(t, b.start, b.end, 0.3, 0.3);
      if (a > 0) {
        const x0 = safe.x + 40, x1 = safe.x + safe.w - 30, y0 = safe.cy + 330, y1 = safe.y + 430;
        const k = ease.inOutCubic(prog(t, b.start + 0.4, 2.6));
        const days = Math.round(365 * k);
        const px = (d) => lerp(x0, x1, d / 365), py = (v) => lerp(y0, y1, (v - 1) / (UP - 1));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = api.rgba('#ffffff', 0.25);
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x0, y1 - 20); ctx.lineTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
        const path = () => { ctx.beginPath(); for (let d = 0; d <= days; d += 3) ctx.lineTo(px(d), py(Math.pow(1.01, d))); ctx.lineTo(px(days), py(Math.pow(1.01, days))); };
        ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = GREEN; ctx.lineWidth = 8;
        api.shadow(ctx, GREEN, 40); path(); ctx.stroke(); api.noShadow(ctx);
        path(); ctx.stroke();
        ctx.fillStyle = WHITE;
        ctx.beginPath(); ctx.arc(px(days), py(Math.pow(1.01, days)), 14, 0, Math.PI * 2); ctx.fill();
        api.text(ctx, `day ${days}`, x0, y0 + 60, { size: 40, family: F.mono, weight: 500, color: GREY, align: 'left', shrink: false });
        api.text(ctx, '1.01 ^ 365', x1, y0 + 60, { size: 40, family: F.mono, weight: 500, color: GREY, align: 'right', shrink: false });
        ctx.restore();
        figure(Math.pow(1.01, days).toFixed(1), '×', safe.cx, safe.y + 210, 250, GREEN, a);
        api.text(ctx, 'where you started', safe.cx, safe.y + 370, { size: 54, weight: 700, color: WHITE, alpha: a, shrink: false });
      }
    }

    // ---- better vs worse: two bars from the same baseline
    {
      const b = BEATS[2], a = fade(t, b.start, b.end, 0.3, 0.3);
      if (a > 0) {
        const base = safe.cy + 420, maxH = 760, bw = 250;
        const small = ease.outCubic(prog(t, b.start + 0.3, 0.5));
        const big = ease.outExpo(prog(t, b.start + 1.2, 1.1));
        const xs = [safe.cx - 190, safe.cx + 190];
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = AMBER;
        api.rrect(ctx, xs[0] - bw / 2, base - Math.max(8, (DOWN / UP) * maxH) * small, bw, Math.max(8, (DOWN / UP) * maxH) * small, 6); ctx.fill();
        ctx.fillStyle = GREEN;
        api.shadow(ctx, GREEN, 40);
        api.rrect(ctx, xs[1] - bw / 2, base - maxH * big, bw, Math.max(1, maxH * big), 14); ctx.fill();
        api.noShadow(ctx);
        ctx.strokeStyle = api.rgba('#ffffff', 0.3); ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(safe.x + 30, base); ctx.lineTo(safe.x + safe.w - 30, base); ctx.stroke();
        api.text(ctx, (DOWN * small).toFixed(2), xs[0], base - 70, { size: 96, family: F.mono, weight: 800, color: AMBER, alpha: small, shrink: false });
        api.text(ctx, (UP * big).toFixed(1), xs[1], base - maxH * big - 70, { size: 110, family: F.mono, weight: 800, color: GREEN, alpha: clamp(big * 3), shrink: false });
        api.text(ctx, '1% worse', xs[0], base + 60, { size: 50, weight: 700, color: WHITE, shrink: false });
        api.text(ctx, '1% better', xs[1], base + 60, { size: 50, weight: 700, color: WHITE, shrink: false });
        api.text(ctx, 'every day, for a year', safe.cx, base + 140, { size: 40, family: F.mono, weight: 500, color: GREY, shrink: false });
        ctx.restore();
      }
    }

    // ---- payoff
    {
      const b = BEATS[3], a = fade(t, b.start, b.end + 1, 0.3, 0.01);
      if (a > 0) {
        api.words(ctx, 'Small. Daily. Compounding.', safe.cx, safe.cy - 40, { size: 150, weight: 800, color: WHITE, maxW: safe.w, maxLines: 3, lineHeight: 1.1 },
          (i) => { const k = ease.outCubic(api.stagger(i, t, b.start + 0.1, 0.35, 0.4)); return { a: a * k, dy: (1 - k) * 40, color: i === 2 ? GREEN : WHITE }; });
      }
    }

    api.vignette(ctx, 0.3);

    // A big figure with a smaller unit sitting on the same baseline.
    function figure(num, unit, x, y, size, color, alpha) {
      ctx.save();
      ctx.globalAlpha *= alpha;
      api.font(ctx, size, F.mono, 800);
      const wn = ctx.measureText(num).width;
      api.font(ctx, size * 0.45, F.mono, 800);
      const wu = ctx.measureText(unit).width;
      const left = x - (wn + wu + 10) / 2;
      api.text(ctx, num, left, y, { size, family: F.mono, weight: 800, color, align: 'left', shrink: false });
      api.text(ctx, unit, left + wn + 10, y + size * 0.16, { size: size * 0.45, family: F.mono, weight: 800, color, align: 'left', shrink: false });
      ctx.restore();
    }
  },
});
