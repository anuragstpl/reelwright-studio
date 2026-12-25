// Sample for the Quote minimal style. One thought, lots of air, slow motion.

const PAPER = ['#f3ede3', '#e9dfd0'], INK = '#2a2622', ACCENT = '#b4552d';

// Lines appear one at a time. `em` marks the phrase set in the accent colour.
const LINES = [
  { at: 0.6, text: 'You don\u2019t need more time.' },
  { at: 3.0, text: 'You need fewer things', em: true },
  { at: 5.2, text: 'asking for it.' },
];
const OUT = 9.4;

defineComposition({
  duration: 10.4,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, lerp } = api;
    api.fill(ctx, PAPER);

    // One slow light drifting across the sheet.
    const lx = lerp(W * 0.15, W * 0.85, t / api.duration), ly = H * (0.3 + 0.08 * Math.sin(t * 0.3));
    ctx.fillStyle = api.radial(ctx, lx, ly, 0, W * 0.9, [[0, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]);
    ctx.fillRect(0, 0, W, H);

    const exit = 1 - ease.inOutCubic(prog(t, OUT, 0.8));
    const drift = 1 + 0.03 * (t / api.duration);
    ctx.save();
    ctx.translate(safe.cx, safe.cy);
    ctx.scale(drift, drift);
    ctx.translate(-safe.cx, -safe.cy);

    // A large opening mark behind the text, barely there.
    api.text(ctx, '\u201C', safe.x + 6, safe.cy - 470, { size: 520, family: api.FONTS.serif, weight: 600, color: api.rgba(INK, 0.09 * exit * prog(t, 0.2, 1.2)), align: 'left', shrink: false });

    const x = safe.x + 30, size = 98, lh = size * 1.26;
    const top = safe.cy - (LINES.length * lh) / 2;
    LINES.forEach((line, i) => {
      const k = ease.outCubic(prog(t, line.at, 0.9));
      if (k <= 0) return;
      api.text(ctx, line.text, x, top + lh * (i + 0.5) + (1 - k) * 24, {
        size, family: api.FONTS.serif, weight: 500, style: line.em ? 'italic' : 'normal', color: line.em ? ACCENT : INK,
        align: 'left', maxW: safe.w - 60, alpha: k * exit, maxLines: 1,
      });
    });

    // A short rule draws itself once the thought is complete.
    const rule = ease.outCubic(prog(t, 6.6, 0.8)) * exit;
    ctx.fillStyle = api.rgba(INK, 0.7);
    ctx.fillRect(x, top + lh * LINES.length + 44, 160 * rule, 3);
    ctx.restore();

    api.grain(ctx, t, 0.08);
  },
});
