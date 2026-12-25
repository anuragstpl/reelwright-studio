// Sample for the Ranking bars style: "The five widest planets".
// Rows arrive from fifth place to first; each bar grows while its number counts up.

const ROWS = [
  { rank: 5, name: 'EARTH', km: 12742, color: '#4dabf7', at: 2.2 },
  { rank: 4, name: 'NEPTUNE', km: 49244, color: '#5c7cfa', at: 4.6 },
  { rank: 3, name: 'URANUS', km: 50724, color: '#63e6be', at: 7.0 },
  { rank: 2, name: 'SATURN', km: 116460, color: '#ffd8a8', at: 9.4 },
  { rank: 1, name: 'JUPITER', km: 139820, color: '#ffa94d', at: 11.8 },
];
const MAX = 139820, PAYOFF = 14.6;
const fmt = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

defineComposition({
  duration: 18.0,

  setup(api) {
    const r = api.rng('stars');
    return { stars: Array.from({ length: 140 }, () => ({ x: r(), y: r(), s: 1 + r() * 3, p: r() * 6 })) };
  },

  render(ctx, t, api, state) {
    const { W, H, safe, ease, prog, clamp, lerp } = api;
    api.fill(ctx, ['#070b1a', '#141033']);
    for (const s of state.stars) {
      ctx.fillStyle = api.rgba('#ffffff', 0.25 + 0.35 * Math.sin(t * 1.2 + s.p));
      ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.s, 0, Math.PI * 2); ctx.fill();
    }

    // Title: big for the hook, then a small header above the chart.
    const small = ease.inOutCubic(prog(t, 1.6, 0.6));
    api.text(ctx, 'THE 5 WIDEST PLANETS', safe.cx, lerp(safe.cy - 60, safe.y + 62, small), { size: lerp(190, 84, small), family: api.FONTS.impact, color: '#ffffff', alpha: ease.outCubic(prog(t, 0.1, 0.4)), maxLines: small > 0.6 ? 1 : 3 });
    api.text(ctx, 'width at the equator, in kilometres', safe.cx, safe.y + 134, { size: 38, weight: 500, color: api.rgba('#ffffff', 0.6), alpha: small });

    const top = safe.y + 200, rowH = 174;
    const barX = safe.x + 96, barMax = safe.w - 96 - 20;
    const pay = ease.inOutCubic(prog(t, PAYOFF, 0.7));
    ROWS.forEach((r) => {
      if (t < r.at) return;
      // First place sits at the top of the list.
      const y = top + (r.rank - 1) * rowH;
      const k = ease.outCubic(prog(t, r.at, 0.45));
      const grow = ease.outCubic(prog(t, r.at + 0.2, 1.1));
      const dim = r.rank === 1 || r.rank === 5 ? 1 : lerp(1, 0.32, pay);
      ctx.save();
      ctx.globalAlpha = k * dim;
      ctx.translate((1 - k) * 120, 0);
      api.text(ctx, String(r.rank), safe.x + 34, y + 84, { size: 112, family: api.FONTS.impact, color: api.rgba('#ffffff', r.rank === 1 ? 1 : 0.5), shrink: false });
      api.text(ctx, r.name, barX, y + 30, { size: 50, weight: 900, color: '#ffffff', align: 'left', letterSpacing: 2, shrink: false });
      const w = Math.max(54, barMax * (r.km / MAX) * grow);
      ctx.fillStyle = api.rgba('#ffffff', 0.07);
      api.rrect(ctx, barX, y + 68, barMax, 64, 32); ctx.fill();
      ctx.fillStyle = api.linear(ctx, barX, 0, barX + w, 0, [api.mix(r.color, '#000000', 0.25), r.color]);
      api.rrect(ctx, barX, y + 68, w, 64, 32); ctx.fill();
      // The planet rides on the end of its bar.
      ctx.fillStyle = r.color;
      ctx.beginPath(); ctx.arc(barX + w - 32, y + 100, 44, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = api.rgba('#000000', 0.16);
      ctx.beginPath(); ctx.arc(barX + w - 20, y + 110, 38, 0, Math.PI * 2); ctx.fill();
      if (r.name === 'SATURN') {
        ctx.strokeStyle = api.rgba('#fff4e0', 0.9); ctx.lineWidth = 8;
        ctx.beginPath(); ctx.ellipse(barX + w - 32, y + 100, 74, 18, -0.3, 0, Math.PI * 2); ctx.stroke();
      }
      api.text(ctx, `${fmt(r.km * grow)} km`, barX + barMax, y + 30, { size: 44, family: api.FONTS.mono, weight: 700, color: r.color, align: 'right', shrink: false });
      ctx.restore();
    });

    // Payoff: how the biggest compares with the smallest on the list.
    if (t >= PAYOFF) {
      const k = ease.outBack(prog(t, PAYOFF + 0.4, 0.55));
      const y = top + 5 * rowH + 56;
      ctx.save();
      ctx.globalAlpha = clamp(k);
      const n = 11, r = 26, gap = (safe.w - 60) / n;
      for (let i = 0; i < n; i++) {
        const pop = ease.outBack(api.stagger(i, t, PAYOFF + 0.7, 0.07, 0.3));
        ctx.fillStyle = '#4dabf7';
        ctx.beginPath(); ctx.arc(safe.x + 30 + gap * (i + 0.5), y, r * pop, 0, Math.PI * 2); ctx.fill();
      }
      api.text(ctx, '11 EARTHS FIT ACROSS JUPITER', safe.cx, y + 104, { size: 76, family: api.FONTS.impact, color: '#ffa94d', maxLines: 1 });
      ctx.restore();
    }
    api.vignette(ctx, 0.45);
    api.grain(ctx, t, 0.04);
  },
});
