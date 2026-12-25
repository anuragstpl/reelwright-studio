// Sample for the Kinetic type style: "Done beats perfect".
// Two colours and one accent; every beat is a flat field with stacked lines that slam in.

const INK = '#0b0b0d', PAPER = '#f4efe6', ACCENT = '#ff4d2e';

// Each beat: field colour, text colour, lines (1-3 words each) and which line gets the accent box.
const BEATS = [
  { start: 0.0, end: 1.9, field: INK, ink: PAPER, lines: ['PERFECT', 'IS A', 'TRAP'], hit: 2 },
  { start: 1.9, end: 4.3, field: PAPER, ink: INK, lines: ['YOU POLISH.', 'NOBODY', 'SEES IT.'], hit: 1 },
  { start: 4.3, end: 6.7, field: ACCENT, ink: INK, lines: ['SHIP', 'THE ROUGH', 'ONE'], hit: -1 },
  { start: 6.7, end: 9.0, field: INK, ink: PAPER, lines: ['FIX IT', 'IN PUBLIC'], hit: 1 },
  { start: 9.0, end: 11.4, field: PAPER, ink: INK, lines: ['DONE', 'BEATS', 'PERFECT'], hit: 0 },
];

defineComposition({
  duration: 11.4,

  setup(api) {
    // Fit every line to the full safe width once, so sizes do not jitter between frames.
    const maxW = api.safe.w - 20;
    for (const b of BEATS) b.sizes = b.lines.map((line) => Math.min(380, Math.floor((100 * maxW) / api.measure(line, 100, api.FONTS.impact, 400))));
    return {};
  },

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, clamp } = api;
    const i = Math.max(0, BEATS.findIndex((b) => t >= b.start && t < b.end));
    const b = BEATS[t >= BEATS[BEATS.length - 1].end ? BEATS.length - 1 : i];
    const prev = BEATS[i - 1];

    // Field: the previous colour, wiped over by the new one in a quarter of a second.
    api.fill(ctx, prev ? prev.field : b.field);
    const wipe = ease.inOutCubic(prog(t, b.start, 0.25));
    ctx.fillStyle = b.field;
    ctx.fillRect(0, 0, W * (prev ? wipe : 1), H);
    if (wipe < 1 && prev) return; // text of the new beat waits for the wipe

    // Stack the lines, left-aligned, centred vertically in the safe area.
    const gap = 34;
    const heights = b.sizes.map((s) => s * 0.92);
    const total = heights.reduce((a, h) => a + h, 0) + gap * (b.lines.length - 1);
    let y = safe.cy - total / 2;
    const out = ease.inCubic(prog(t, b.end - 0.18, 0.18)); // fast exit
    const x = safe.x + 10 - out * 240;

    b.lines.forEach((line, n) => {
      const size = b.sizes[n];
      const h = heights[n];
      const k = api.spring(prog(t, b.start + 0.25 + n * 0.11, 0.42), 0.55);
      const drift = (api.noise(n * 7.3, t * 0.9) - 0.5) * 6;
      ctx.save();
      ctx.globalAlpha = clamp(k * 3) * (1 - out);
      ctx.translate(x + drift, y + h / 2 + (1 - k) * 120);
      ctx.scale(0.72 + 0.28 * k, 0.72 + 0.28 * k);
      api.font(ctx, size, api.FONTS.impact, 400);
      const w = ctx.measureText(line).width;
      let color = b.ink;
      if (n === b.hit) {
        // Accent box grows from the left behind the line that carries the point.
        const box = ease.outExpo(prog(t, b.start + 0.5 + n * 0.11, 0.35));
        const pulse = 1 + 0.03 * Math.sin((t - b.start) * 5);
        ctx.fillStyle = b.field === ACCENT ? INK : ACCENT;
        ctx.fillRect(-16, -size * 0.56 * pulse, (w + 32) * box, size * 1.12 * pulse);
        color = b.field === ACCENT ? ACCENT : b.field === INK ? INK : PAPER;
        if (box < 0.5) color = b.ink;
      }
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(line, 0, size * 0.04);
      ctx.restore();
      y += h + gap;
    });

    // A rule that draws itself under the stack while the beat holds.
    const rule = ease.outCubic(prog(t, b.start + 0.8, 0.5)) * (1 - out);
    ctx.fillStyle = b.field === ACCENT ? INK : ACCENT;
    ctx.fillRect(safe.x + 10, y + 26, (safe.w - 20) * rule, 12);

    // Beat counter, small and steady in the top-left of the safe area.
    api.text(ctx, `${i + 1} / ${BEATS.length}`, safe.x + 10, safe.y + 30, { size: 44, weight: 800, color: api.rgba(b.ink, 0.6), align: 'left', letterSpacing: 4, shrink: false });
  },
});
