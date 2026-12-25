// Sample for the News flash style: a light-hearted office bulletin.
// Bug, headline card, lower thirds that swap, and a ticker that never runs out.

const NAVY = '#0a1630', RED = '#e4002b', WHITE = '#ffffff', SOFT = '#b8c4d9', YELLOW = '#ffd400';

const HEAD = { start: 0, end: 12.6, text: 'COFFEE MACHINE BACK ONLINE' };
const THIRDS = [
  { start: 2.6, end: 5.8, label: 'WHAT HAPPENED', fact: 'Repaired at 8:52 after a two-day outage.' },
  { start: 5.8, end: 9.0, label: 'WHY IT MATTERS', fact: 'Morning meetings had been running on tea.' },
  { start: 9.0, end: 12.6, label: 'WHAT HAPPENS NEXT', fact: 'Normal service expected by 9:15.' },
];
const TICKER = 'Third floor reports the first working espresso since Tuesday   \u2022   Biscuit reserves stable   \u2022   Facilities thanks everyone for their patience   \u2022   ';

defineComposition({
  duration: 12.6,

  setup(api) {
    const r = api.rng('dots');
    return { dots: Array.from({ length: 220 }, () => ({ x: r(), y: r(), s: 2 + r() * 4 })) };
  },

  render(ctx, t, api, state) {
    const { W, H, safe, ease, prog } = api;
    api.fill(ctx, [NAVY, '#081024']);

    // Backdrop: a field of dots and two slow diagonal light sweeps.
    for (const d of state.dots) { ctx.fillStyle = api.rgba(SOFT, 0.07); ctx.beginPath(); ctx.arc(d.x * W, d.y * H, d.s, 0, Math.PI * 2); ctx.fill(); }
    for (let i = 0; i < 2; i++) {
      const x = ((t * 0.08 + i * 0.5) % 1) * (W + 900) - 450;
      ctx.save();
      ctx.translate(x, 0); ctx.rotate(0.35);
      ctx.fillStyle = api.linear(ctx, -200, 0, 200, 0, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,0.06)'], [1, 'rgba(255,255,255,0)']]);
      ctx.fillRect(-200, -H, 400, H * 3);
      ctx.restore();
    }

    // Bug, top-left: a dot that blinks once a second.
    const bugIn = ease.outCubic(prog(t, 0.1, 0.3));
    ctx.save();
    ctx.translate(safe.x - (1 - bugIn) * 400, safe.y + 8);
    ctx.fillStyle = RED; api.rrect(ctx, 0, 0, 250, 72, 10); ctx.fill();
    ctx.fillStyle = api.rgba(WHITE, t % 1 < 0.5 ? 1 : 0.3); ctx.beginPath(); ctx.arc(38, 36, 12, 0, Math.PI * 2); ctx.fill();
    api.text(ctx, 'UPDATE', 68, 38, { size: 40, weight: 800, color: WHITE, align: 'left', letterSpacing: 3, shrink: false });
    ctx.restore();
    api.text(ctx, '08:52', safe.x + safe.w, safe.y + 46, { size: 44, family: api.FONTS.mono, weight: 600, color: SOFT, align: 'right', alpha: bugIn, shrink: false });

    // Headline card: the red bar draws first, then the panel wipes out from it.
    const bar = ease.outCubic(prog(t, 0.3, 0.3)), panel = ease.outCubic(prog(t, 0.55, 0.35));
    const cx = safe.x, cy = safe.y + 250, cw = safe.w, ch = 520;
    ctx.fillStyle = RED; ctx.fillRect(cx, cy, 14, ch * bar);
    ctx.save();
    ctx.beginPath(); ctx.rect(cx + 14, cy, (cw - 14) * panel, ch); ctx.clip();
    ctx.fillStyle = WHITE; api.rrect(ctx, cx + 14, cy, cw - 14, ch, 24); ctx.fill();
    api.words(ctx, HEAD.text, cx + 60, cy + ch / 2, { size: 128, weight: 900, color: NAVY, align: 'left', maxW: cw - 110, maxLines: 3, lineHeight: 1.0 },
      (i) => { const k = ease.outCubic(api.stagger(i, t, 0.8, 0.08, 0.3)); return { a: k, dx: (1 - k) * -40 }; });
    ctx.restore();
    const flash = 1 - prog(t, 0.55, 0.07); // two frames of white on the headline
    if (t >= 0.55 && flash > 0) { ctx.fillStyle = api.rgba(WHITE, 0.6 * flash); ctx.fillRect(0, 0, W, H); }

    // Lower thirds: each slides up from behind the ticker and back down.
    const ty = H - safe.bottom - 70; // top of the ticker strip
    for (const l of THIRDS) {
      if (t < l.start || t > l.end + 0.3) continue;
      const up = ease.outCubic(prog(t, l.start, 0.3)) * (1 - ease.inCubic(prog(t, l.end - 0.25, 0.25)));
      const y = ty - 250 * up + 20;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, ty); ctx.clip();
      ctx.fillStyle = RED; ctx.fillRect(safe.x, y, 470, 70);
      api.text(ctx, l.label, safe.x + 24, y + 37, { size: 36, weight: 800, color: WHITE, align: 'left', letterSpacing: 3, shrink: false });
      ctx.fillStyle = WHITE; ctx.fillRect(safe.x, y + 70, safe.w, 150);
      api.text(ctx, l.fact, safe.x + 24, y + 145, { size: 54, weight: 700, color: NAVY, align: 'left', maxW: safe.w - 48, maxLines: 2 });
      ctx.restore();
    }

    // Ticker: text moves at a constant 220 px a second and repeats.
    ctx.fillStyle = '#050b1c'; ctx.fillRect(0, ty, W, 70);
    ctx.fillStyle = YELLOW; ctx.fillRect(0, ty, W, 4);
    api.font(ctx, 38, api.FONTS.sans, 600);
    const loop = ctx.measureText(TICKER).width;
    const off = (220 * t) % loop;
    ctx.fillStyle = WHITE; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (let x = -off; x < W; x += loop) ctx.fillText(TICKER, x, ty + 38);
  },
});
