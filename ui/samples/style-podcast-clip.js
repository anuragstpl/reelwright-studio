// Sample for the Podcast clip style: a speaker card, a moving waveform and captions that follow the voice.

const CUES = [
  { start: 0.4, end: 3.6, text: 'Nobody remembers how many drafts you wrote.' },
  { start: 3.9, end: 7.2, text: 'They remember the one you finished.' },
  { start: 7.6, end: 11.2, text: 'So finish badly. Finish late. But finish.' },
  { start: 11.5, end: 14.6, text: 'A finished draft can be fixed. An idea cannot.' },
];
const ACCENT = '#ff7a59', BG = '#14131a', TOTAL = 16.0;

defineComposition({
  duration: 16.0,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, clamp, lerp } = api;
    api.fill(ctx, [BG, '#0c0b10']);
    ctx.fillStyle = api.radial(ctx, safe.cx, safe.y + 300, 0, 760, [api.rgba(ACCENT, 0.22), api.rgba(ACCENT, 0)]);
    ctx.fillRect(0, 0, W, H);

    const cue = CUES.find((c) => t >= c.start && t < c.end);
    const talking = Math.max(0.08, ...CUES.map((c) => api.fade(t, c.start, c.end, 0.15, 0.25)));
    const intro = ease.outCubic(prog(t, 0.05, 0.5));

    // Which show this is.
    ctx.save();
    ctx.globalAlpha = intro;
    ctx.fillStyle = api.rgba('#ffffff', 0.1);
    api.rrect(ctx, safe.cx - 270, safe.y + 20, 540, 76, 38); ctx.fill();
    ctx.fillStyle = ACCENT;
    ctx.beginPath(); ctx.arc(safe.cx - 226, safe.y + 58, 12, 0, Math.PI * 2); ctx.fill();
    api.text(ctx, 'The Small Hours, episode 42', safe.cx + 16, safe.y + 60, { size: 34, weight: 700, color: '#ffffff', maxW: 430, maxLines: 1 });

    // The speaker.
    const ay = safe.y + 290, pulse = 1 + 0.035 * talking * Math.sin(t * 9);
    ctx.strokeStyle = api.rgba(ACCENT, 0.3 + 0.35 * talking);
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(safe.cx, ay, 150 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = api.linear(ctx, safe.cx - 120, ay - 120, safe.cx + 120, ay + 120, ['#ffb199', ACCENT]);
    ctx.beginPath(); ctx.arc(safe.cx, ay, 124, 0, Math.PI * 2); ctx.fill();
    api.text(ctx, 'MO', safe.cx, ay + 6, { size: 104, family: api.FONTS.impact, color: BG, shrink: false });
    api.text(ctx, 'Maya Okafor', safe.cx, ay + 214, { size: 60, weight: 800, color: '#ffffff', shrink: false });
    api.text(ctx, 'novelist', safe.cx, ay + 278, { size: 40, weight: 500, color: api.rgba('#ffffff', 0.6), shrink: false });
    ctx.restore();

    // Waveform: taller while someone is speaking, coloured up to the playhead.
    const bars = 44, wy = safe.y + 720, bw = (safe.w - 40) / bars;
    for (let i = 0; i < bars; i++) {
      const env = 0.35 + 0.65 * Math.sin((i / (bars - 1)) * Math.PI);
      const v = api.noise(i * 0.45, t * 5.5) * 0.75 + 0.25 * Math.abs(Math.sin(t * 11 + i));
      const h = 14 + 190 * v * env * lerp(0.06, 1, talking);
      ctx.fillStyle = i / bars < t / TOTAL ? ACCENT : api.rgba('#ffffff', 0.45);
      api.rrect(ctx, safe.x + 20 + i * bw + bw * 0.2, wy - h / 2, bw * 0.6, h, bw * 0.3); ctx.fill();
    }

    // Captions: words light up as they are said.
    if (cue) {
      const count = cue.text.split(' ').length;
      const said = ((t - cue.start) / (cue.end - cue.start - 0.4)) * count;
      ctx.save();
      ctx.globalAlpha = api.fade(t, cue.start, cue.end, 0.15, 0.15);
      api.words(ctx, cue.text, safe.cx, safe.y + 1030, { size: 80, weight: 900, color: '#ffffff', maxW: safe.w - 10, maxLines: 4, lineHeight: 1.14 },
        (i) => ({ a: i < said ? 1 : 0.28, dy: 0 }));
      ctx.restore();
    } else if (t >= 14.8) {
      const k = ease.outBack(prog(t, 14.85, 0.45));
      api.text(ctx, 'FULL EPISODE OUT NOW', safe.cx, safe.y + 1030, { size: 130, family: api.FONTS.impact, color: ACCENT, alpha: clamp(k), maxLines: 2 });
    }

    // Playhead.
    const py = safe.y + safe.h - 30;
    const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    ctx.fillStyle = api.rgba('#ffffff', 0.18);
    api.rrect(ctx, safe.x + 20, py, safe.w - 40, 8, 4); ctx.fill();
    ctx.fillStyle = ACCENT;
    api.rrect(ctx, safe.x + 20, py, (safe.w - 40) * clamp(t / TOTAL), 8, 4); ctx.fill();
    api.text(ctx, clock(1325 + t), safe.x + 20, py - 40, { size: 32, family: api.FONTS.mono, weight: 500, color: api.rgba('#ffffff', 0.6), align: 'left', shrink: false });
    api.text(ctx, 'from a 48 minute talk', safe.x + safe.w - 20, py - 40, { size: 32, weight: 500, color: api.rgba('#ffffff', 0.6), align: 'right', shrink: false });
    api.vignette(ctx, 0.3);
  },
});
