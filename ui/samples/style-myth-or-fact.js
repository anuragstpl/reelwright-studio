// Sample for the Myth or fact style: three claims, each one stamped and then explained.

const CLAIMS = [
  { start: 1.8, claim: 'We only use 10% of our brains.', fact: false, why: 'Brain scans show activity in almost every region, even while we sleep.' },
  { start: 6.6, claim: 'Goldfish forget everything after three seconds.', fact: false, why: 'They remember for months, and can be trained to push a lever for food.' },
  { start: 11.4, claim: 'Honey never goes off.', fact: true, why: 'Sealed honey keeps for thousands of years. It is too dry for microbes to grow.' },
];
const SPAN = 4.8, STAMP = 2.0;
const RED = '#e03131', GREEN = '#2f9e44', PAPER = '#f6efe1', INK = '#1d1b26';

defineComposition({
  duration: 18.0,

  render(ctx, t, api) {
    const { H, safe, ease, prog, clamp, lerp } = api;
    api.fill(ctx, ['#232042', '#12101f']);
    ctx.save();
    ctx.strokeStyle = api.rgba('#ffffff', 0.03);
    ctx.lineWidth = 40;
    for (let i = -6; i < 16; i++) {
      const x = i * 160 + ((t * 12) % 160);
      ctx.beginPath(); ctx.moveTo(x, -40); ctx.lineTo(x - 700, H + 40); ctx.stroke();
    }
    ctx.restore();

    // Hook.
    if (t < 1.9) {
      const out = 1 - ease.inCubic(prog(t, 1.55, 0.3));
      api.text(ctx, 'MYTH', safe.cx, safe.cy - 250, { size: 260, family: api.FONTS.impact, color: RED, alpha: out * clamp(ease.outBack(prog(t, 0.05, 0.4))), shrink: false });
      api.text(ctx, 'or', safe.cx, safe.cy - 70, { size: 90, family: api.FONTS.serif, style: 'italic', weight: 500, color: '#ffffff', alpha: out * ease.outCubic(prog(t, 0.35, 0.3)), shrink: false });
      api.text(ctx, 'FACT?', safe.cx, safe.cy + 120, { size: 260, family: api.FONTS.impact, color: GREEN, alpha: out * clamp(ease.outBack(prog(t, 0.55, 0.4))), shrink: false });
    }

    CLAIMS.forEach((c, i) => {
      const end = c.start + SPAN;
      if (t < c.start - 0.05 || t >= end) return;
      const out = 1 - ease.inCubic(prog(t, end - 0.3, 0.3));
      const k = clamp(ease.outBack(prog(t, c.start, 0.5)));
      const stampAt = c.start + STAMP;
      const col = c.fact ? GREEN : RED;
      const card = { x: safe.x + 10, y: safe.y + 210, w: safe.w - 20, h: 600 };

      api.text(ctx, `CLAIM ${i + 1} OF ${CLAIMS.length}`, safe.cx, safe.y + 100, { size: 44, weight: 800, color: api.rgba('#ffffff', 0.7), alpha: out * k, letterSpacing: 4, shrink: false });

      ctx.save();
      ctx.globalAlpha = out * k;
      ctx.translate(card.x + card.w / 2, card.y + card.h / 2);
      ctx.rotate(lerp(-0.08, -0.015, k));
      ctx.scale(lerp(0.8, 1, k), lerp(0.8, 1, k));
      const hit = prog(t, stampAt, 0.35);
      if (hit > 0 && hit < 1) ctx.translate(Math.sin(hit * 40) * 10 * (1 - hit), 0);
      api.shadow(ctx, 'rgba(0,0,0,0.45)', 50, 0, 24);
      ctx.fillStyle = PAPER;
      api.rrect(ctx, -card.w / 2, -card.h / 2, card.w, card.h, 36); ctx.fill();
      api.noShadow(ctx);
      api.text(ctx, '\u201c', -card.w / 2 + 80, -card.h / 2 + 130, { size: 230, family: api.FONTS.serif, weight: 700, color: api.rgba(INK, 0.16), shrink: false });
      api.text(ctx, c.claim, 0, -64, { size: 80, weight: 900, color: INK, maxW: card.w - 120, maxLines: 4, lineHeight: 1.1 });

      // The stamp lands on the corner of the card.
      if (t >= stampAt) {
        const s = ease.outCubic(prog(t, stampAt, 0.22));
        ctx.save();
        ctx.translate(card.w / 2 - 220, card.h / 2 - 40);
        ctx.rotate(-0.2);
        ctx.scale(lerp(2.6, 1, s), lerp(2.6, 1, s));
        ctx.globalAlpha *= clamp(s * 1.5);
        ctx.strokeStyle = col;
        ctx.fillStyle = api.rgba(PAPER, 0.94);
        ctx.lineWidth = 12;
        api.rrect(ctx, -190, -84, 380, 168, 22); ctx.fill(); ctx.stroke();
        ctx.lineWidth = 4;
        api.rrect(ctx, -172, -66, 344, 132, 12); ctx.stroke();
        api.text(ctx, c.fact ? 'FACT' : 'MYTH', 0, 6, { size: 130, family: api.FONTS.impact, color: col, letterSpacing: 6, shrink: false });
        ctx.restore();
      }
      ctx.restore();

      // Thinking dots until the stamp, then the reason.
      if (t < stampAt) {
        for (let d = 0; d < 3; d++) {
          const b = 0.5 + 0.5 * Math.sin(t * 7 - d * 0.9);
          ctx.fillStyle = api.rgba('#ffffff', (0.25 + 0.6 * b) * out * k);
          ctx.beginPath(); ctx.arc(safe.cx - 60 + d * 60, safe.y + 1010, 16 + 5 * b, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        const w = ease.outCubic(prog(t, stampAt + 0.3, 0.45));
        ctx.fillStyle = api.rgba(col, out * w);
        api.rrect(ctx, safe.cx - 60, safe.y + 930, 120, 10, 5); ctx.fill();
        api.text(ctx, c.why, safe.cx, safe.y + 1090, { size: 58, weight: 600, color: '#ffffff', alpha: out * w, maxW: safe.w - 30, maxLines: 4, lineHeight: 1.22 });
      }
    });

    // Sign-off.
    if (t >= 16.2) {
      const k = ease.outBack(prog(t, 16.25, 0.5));
      api.text(ctx, 'WHICH ONE FOOLED YOU?', safe.cx, safe.cy - 60, { size: 150, family: api.FONTS.impact, color: '#ffffff', alpha: clamp(k), maxLines: 3 });
    }
    api.vignette(ctx, 0.4);
    api.grain(ctx, t, 0.05);
  },
});
