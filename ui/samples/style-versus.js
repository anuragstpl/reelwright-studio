// Sample for the Versus style: "Notebook vs notes app".
// The frame is split in two. Each round names a test and gives one side the point.

const A = { name: 'NOTEBOOK', bg: '#f4ead6', ink: '#221b12', accent: '#d9480f' };
const B = { name: 'NOTES APP', bg: '#12305c', ink: '#eef4ff', accent: '#4dabf7' };
const ROUNDS = [
  { at: 2.4, test: 'FINDING IT AGAIN', a: 'Flip through pages', b: 'Search finds it', win: 'b' },
  { at: 5.0, test: 'BATTERY', a: 'Never runs out', b: 'Dies at 2%', win: 'a' },
  { at: 7.6, test: 'STAYING FOCUSED', a: 'No notifications', b: 'One tap from chat', win: 'a' },
  { at: 10.2, test: 'SHARING', a: 'Take a photo first', b: 'Send in a second', win: 'b' },
];
const VERDICT = 13.0;

defineComposition({
  duration: 16.0,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, clamp, lerp } = api;
    const mid = W / 2;
    const ax = (safe.x + mid) / 2, bx = (mid + safe.x + safe.w) / 2;
    const half = mid - safe.x - 30;

    // Two fields that slide in from the sides.
    const open = ease.outCubic(prog(t, 0, 0.5));
    ctx.fillStyle = A.bg; ctx.fillRect(lerp(-mid, 0, open), 0, mid, H);
    ctx.fillStyle = B.bg; ctx.fillRect(lerp(W, mid, open), 0, mid, H);

    // Names and running score.
    const score = (side) => ROUNDS.filter((r) => r.win === side && t >= r.at + 1.1).length;
    const names = ease.outBack(prog(t, 0.35, 0.5));
    [[A, ax, 'a'], [B, bx, 'b']].forEach(([S, x, side]) => {
      api.text(ctx, S.name, x, safe.y + 70, { size: 78, family: api.FONTS.impact, color: S.ink, alpha: clamp(names), maxW: half, letterSpacing: 2 });
      const n = score(side);
      const last = ROUNDS.filter((r) => r.win === side && t >= r.at + 1.1).pop();
      const bump = last ? 1 + 0.35 * (1 - ease.outCubic(prog(t, last.at + 1.1, 0.4))) : 1;
      api.text(ctx, String(n), x, safe.y + 215, { size: 170 * bump, family: api.FONTS.impact, color: S.accent, alpha: clamp(names), shrink: false });
    });

    // The badge in the middle.
    const badge = ease.outBack(prog(t, 0.6, 0.5));
    ctx.save();
    ctx.translate(mid, safe.y + 150);
    ctx.scale(badge, badge);
    ctx.rotate(-0.08);
    ctx.fillStyle = '#111111';
    ctx.beginPath(); ctx.arc(0, 0, 74, 0, Math.PI * 2); ctx.fill();
    api.text(ctx, 'VS', 0, 4, { size: 76, family: api.FONTS.impact, color: '#ffd43b', shrink: false });
    ctx.restore();

    // Rounds: a band with the test, then one line per side, then the point.
    ROUNDS.forEach((r, i) => {
      if (t < r.at || t >= VERDICT + 0.3) return;
      const y = safe.y + 390 + i * 250;
      const k = ease.outCubic(prog(t, r.at, 0.4));
      const fadeOut = 1 - ease.inCubic(prog(t, VERDICT - 0.1, 0.35));
      ctx.save();
      ctx.globalAlpha = k * fadeOut;
      ctx.fillStyle = '#111111';
      const bw = api.measure(r.test, 36, api.FONTS.sans, 800) + 62;
      api.rrect(ctx, mid - bw / 2, y - 30, bw, 60, 30); ctx.fill();
      api.text(ctx, r.test, mid, y + 1, { size: 36, weight: 800, color: '#ffffff', letterSpacing: 2, shrink: false, maxW: 900 });
      ctx.restore();

      [[A, ax, 'a', r.a], [B, bx, 'b', r.b]].forEach(([S, x, side, line]) => {
        const lk = ease.outCubic(prog(t, r.at + 0.35, 0.4));
        const won = r.win === side;
        const decided = clamp(prog(t, r.at + 1.1, 0.3));
        api.text(ctx, line, x, y + 92, { size: 46, weight: won ? 800 : 600, color: S.ink, alpha: lk * fadeOut * (won ? 1 : lerp(1, 0.45, decided)), maxW: half, maxLines: 2 });
        if (won && decided > 0) {
          const pop = ease.outBack(decided);
          ctx.save();
          ctx.globalAlpha = fadeOut;
          ctx.translate(x, y + 170);
          ctx.scale(pop, pop);
          ctx.fillStyle = S.accent;
          api.rrect(ctx, -104, -29, 208, 58, 29); ctx.fill();
          api.text(ctx, '+1 POINT', 0, 1, { size: 36, weight: 900, color: side === 'a' ? '#fff8ec' : '#0b2244', letterSpacing: 2, shrink: false });
          ctx.restore();
        }
      });
    });

    // Verdict card over both halves.
    if (t >= VERDICT) {
      const k = ease.outBack(prog(t, VERDICT + 0.1, 0.55));
      ctx.save();
      ctx.translate(safe.cx, safe.y + 860);
      ctx.scale(clamp(k) * 0.2 + 0.8 * k, clamp(k) * 0.2 + 0.8 * k);
      ctx.globalAlpha = clamp(k * 1.5);
      api.shadow(ctx, 'rgba(0,0,0,0.4)', 50, 0, 20);
      ctx.fillStyle = '#111111';
      api.rrect(ctx, -safe.w / 2 + 10, -330, safe.w - 20, 660, 44); ctx.fill();
      api.noShadow(ctx);
      api.text(ctx, '2 : 2', 0, -180, { size: 190, family: api.FONTS.impact, color: '#ffd43b', shrink: false });
      api.text(ctx, 'USE BOTH', 0, 0, { size: 120, family: api.FONTS.impact, color: '#ffffff', shrink: false });
      api.text(ctx, 'Catch it on the phone. Think it through on paper.', 0, 170, { size: 50, weight: 600, color: api.rgba('#ffffff', 0.86), maxW: safe.w - 140, maxLines: 3, lineHeight: 1.2 });
      ctx.restore();
    }
    api.grain(ctx, t, 0.04);
  },
});
