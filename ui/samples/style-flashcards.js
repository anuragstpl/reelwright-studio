// Sample for the Flashcards style: three words, and each card flips to show what the word means.

const CARDS = [
  { start: 1.8, word: 'madrugada', say: 'mah-droo-GAH-dah', means: 'The hours between midnight and dawn.', eg: 'Llegamos de madrugada.', en: 'We arrived in the small hours.' },
  { start: 6.8, word: 'sobremesa', say: 'soh-breh-MEH-sah', means: 'Time spent talking at the table after a meal.', eg: 'La sobremesa dur\u00f3 dos horas.', en: 'The talk after lunch lasted two hours.' },
  { start: 11.8, word: 'estrenar', say: 'es-treh-NAR', means: 'To wear or use something for the first time.', eg: 'Hoy estreno zapatos.', en: 'Today I am wearing my new shoes for the first time.' },
];
const SPAN = 5.0, FLIP = 2.0;
const PAPER = '#fffaf0', INK = '#16302d', GOLD = '#f59f00', DEEP = '#b86e00';

defineComposition({
  duration: 19.0,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, clamp } = api;
    api.fill(ctx, ['#0f766e', '#0b3f3b']);
    ctx.strokeStyle = api.rgba('#ffffff', 0.05);
    ctx.lineWidth = 3;
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(W * 0.85, H * 0.12, 160 + i * 150 + ((t * 14) % 150), 0, Math.PI * 2); ctx.stroke(); }

    // Hook.
    if (t < 1.9) {
      const out = 1 - ease.inCubic(prog(t, 1.55, 0.3));
      api.text(ctx, '3 SPANISH WORDS', safe.cx, safe.cy - 130, { size: 200, family: api.FONTS.impact, color: GOLD, alpha: out * clamp(ease.outBack(prog(t, 0.05, 0.45))), maxLines: 2 });
      api.text(ctx, 'English needs a whole sentence for each.', safe.cx, safe.cy + 150, { size: 54, weight: 700, color: '#ffffff', alpha: out * ease.outCubic(prog(t, 0.45, 0.4)), maxLines: 2 });
    }

    const card = { w: safe.w - 30, h: 800, x: safe.cx, y: safe.y + 560 };
    let showing = -1;
    CARDS.forEach((c, i) => {
      const end = c.start + SPAN;
      if (t < c.start - 0.05 || t >= end) return;
      showing = i;
      const inK = ease.outCubic(prog(t, c.start, 0.45)), outK = ease.inCubic(prog(t, end - 0.35, 0.35));
      const flip = ease.inOutCubic(prog(t, c.start + FLIP, 0.6));
      const back = flip > 0.5;
      const L = -card.w / 2 + 56;
      ctx.save();
      ctx.translate(card.x + (1 - inK) * W - outK * W, card.y);
      ctx.rotate((1 - inK) * 0.12 - outK * 0.12);
      // The cards still waiting underneath.
      for (let s = 2; s >= 1; s--) {
        ctx.save();
        ctx.rotate(s * 0.03);
        ctx.fillStyle = api.rgba(PAPER, 0.4 / s);
        api.rrect(ctx, -card.w / 2, -card.h / 2 + s * 18, card.w, card.h, 48); ctx.fill();
        ctx.restore();
      }
      ctx.scale(Math.max(0.02, Math.abs(Math.cos(flip * Math.PI))), 1);
      api.shadow(ctx, 'rgba(0,0,0,0.35)', 50, 0, 22);
      ctx.fillStyle = back ? PAPER : '#ffffff';
      api.rrect(ctx, -card.w / 2, -card.h / 2, card.w, card.h, 48); ctx.fill();
      api.noShadow(ctx);
      ctx.fillStyle = GOLD;
      api.rrect(ctx, L, -card.h / 2 + 56, 96, 12, 6); ctx.fill();
      api.text(ctx, back ? 'MEANING' : `WORD ${i + 1} OF ${CARDS.length}`, L, -card.h / 2 + 116, { size: 36, weight: 800, color: api.rgba(INK, 0.55), align: 'left', letterSpacing: 4, shrink: false });
      if (!back) {
        api.text(ctx, c.word, 0, -30, { size: 150, weight: 900, color: INK, maxW: card.w - 110, maxLines: 1 });
        api.text(ctx, c.say, 0, 110, { size: 50, family: api.FONTS.mono, weight: 500, color: api.rgba(INK, 0.6), maxW: card.w - 110, maxLines: 1 });
      } else {
        api.text(ctx, c.word, L, -card.h / 2 + 214, { size: 80, weight: 900, color: DEEP, align: 'left', maxW: card.w - 110, maxLines: 1 });
        api.text(ctx, c.means, L, -40, { size: 66, weight: 800, color: INK, align: 'left', maxW: card.w - 112, maxLines: 3, lineHeight: 1.14 });
        ctx.fillStyle = api.rgba(INK, 0.15);
        ctx.fillRect(L, 110, card.w - 112, 4);
        api.text(ctx, c.eg, L, 186, { size: 54, family: api.FONTS.serif, style: 'italic', weight: 600, color: INK, align: 'left', maxW: card.w - 112, maxLines: 1 });
        api.text(ctx, c.en, L, 290, { size: 42, weight: 500, color: api.rgba(INK, 0.65), align: 'left', maxW: card.w - 112, maxLines: 2, lineHeight: 1.2 });
      }
      ctx.restore();
    });

    // Which card we are on.
    if (t >= 1.8 && t < 16.8) {
      CARDS.forEach((c, i) => {
        ctx.fillStyle = i <= showing ? GOLD : api.rgba('#ffffff', 0.3);
        api.rrect(ctx, safe.cx - 130 + i * 92, safe.y + 1080, 76, 14, 7); ctx.fill();
      });
    }

    // Sign-off.
    if (t >= 16.8) {
      const k = clamp(ease.outBack(prog(t, 16.85, 0.5)));
      api.text(ctx, '3 NEW WORDS', safe.cx, safe.cy - 110, { size: 200, family: api.FONTS.impact, color: GOLD, alpha: k, maxLines: 2 });
      api.text(ctx, 'Say one out loud today.', safe.cx, safe.cy + 130, { size: 60, weight: 700, color: '#ffffff', alpha: ease.outCubic(prog(t, 17.3, 0.4)) });
    }
    api.vignette(ctx, 0.3);
  },
});
