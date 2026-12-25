// Sample for the Quiz challenge style: two questions, a timer and a reveal each.

const QUESTIONS = [
  { start: 1.8, think: 3.6, end: 8.6, q: 'Which planet has a day longer than its year?', options: ['Mars', 'Venus', 'Jupiter', 'Mercury'], right: 1, fact: 'Venus turns so slowly that one spin takes longer than one trip round the Sun.' },
  { start: 8.6, think: 3.6, end: 15.6, q: 'How many hearts does an octopus have?', options: ['One', 'Two', 'Three', 'Eight'], right: 2, fact: 'Two pump blood through the gills. The third serves the rest of the body.' },
];
const LETTERS = ['A', 'B', 'C', 'D'];
const GOOD = '#3ddc84', BAD = '#ff5d73', GOLD = '#ffd43b';

defineComposition({
  duration: 18.0,

  setup(api) {
    const r = api.rng('quiz-dots');
    return { dots: Array.from({ length: 46 }, () => ({ x: r(), y: r(), s: 6 + r() * 22, p: r() * 6 })) };
  },

  render(ctx, t, api, state) {
    const { W, H, safe, ease, prog, clamp, lerp } = api;
    api.fill(ctx, ['#3a1c8f', '#16104a']);
    for (const d of state.dots) {
      ctx.fillStyle = api.rgba('#ffffff', 0.04 + 0.04 * Math.sin(t * 0.8 + d.p));
      ctx.beginPath(); ctx.arc(d.x * W, ((d.y + t * 0.012) % 1) * H, d.s, 0, Math.PI * 2); ctx.fill();
    }

    // Hook.
    if (t < 1.9) {
      const k = ease.outBack(prog(t, 0.05, 0.45)), out = 1 - ease.inCubic(prog(t, 1.55, 0.3));
      api.text(ctx, '2 QUESTIONS', safe.cx, safe.cy - 130, { size: 190, family: api.FONTS.impact, color: GOLD, alpha: out * clamp(k), shrink: true });
      api.text(ctx, '4 seconds each. No searching.', safe.cx, safe.cy + 70, { size: 62, weight: 700, color: '#ffffff', alpha: out * ease.outCubic(prog(t, 0.45, 0.4)) });
    }

    QUESTIONS.forEach((Q, qi) => {
      if (t < Q.start - 0.05 || t >= Q.end) return;
      const local = t - Q.start;
      const reveal = Q.start + 0.9 + Q.think;
      const shown = t >= reveal;
      const out = 1 - ease.inCubic(prog(t, Q.end - 0.3, 0.3));
      const slide = (1 - ease.outCubic(prog(t, Q.start, 0.45))) * W;
      ctx.save();
      ctx.globalAlpha = out;
      ctx.translate(slide, 0);

      // Counter and timer ring.
      api.text(ctx, `QUESTION ${qi + 1} OF ${QUESTIONS.length}`, safe.x, safe.y + 54, { size: 44, weight: 800, color: api.rgba('#ffffff', 0.75), align: 'left', letterSpacing: 3, shrink: false });
      const left = clamp(1 - (local - 0.9) / Q.think);
      const cx = safe.x + safe.w - 84, cy = safe.y + 60;
      ctx.lineWidth = 16;
      ctx.strokeStyle = api.rgba('#ffffff', 0.16);
      ctx.beginPath(); ctx.arc(cx, cy, 62, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = shown ? GOOD : left < 0.3 ? BAD : GOLD;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, 62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (shown ? 1 : left)); ctx.stroke();
      api.text(ctx, shown ? '!' : String(Math.max(1, Math.ceil(left * Q.think))), cx, cy + 2, { size: 64, family: api.FONTS.impact, color: '#ffffff', shrink: false });

      // Question.
      api.words(ctx, Q.q, safe.cx, safe.y + 300, { size: 84, weight: 900, color: '#ffffff', maxW: safe.w - 20, maxLines: 4 },
        (i) => { const k = ease.outCubic(api.stagger(i, t, Q.start + 0.15, 0.05, 0.3)); return { a: k, dy: (1 - k) * 30 }; });

      // Options.
      Q.options.forEach((opt, i) => {
        const k = ease.outBack(api.stagger(i, t, Q.start + 0.75, 0.1, 0.4));
        const right = i === Q.right;
        const hit = shown ? ease.outBack(prog(t, reveal, 0.4)) : 0;
        const y = safe.y + 520 + i * 152;
        const x = safe.x + 10, w = safe.w - 20, h = 124;
        ctx.save();
        ctx.globalAlpha = out * clamp(k) * (shown && !right ? lerp(1, 0.38, clamp(hit)) : 1);
        ctx.translate(x + w / 2, y + h / 2);
        ctx.scale(lerp(0.9, 1, clamp(k)) * (right ? 1 + 0.04 * hit : 1), lerp(0.9, 1, clamp(k)) * (right ? 1 + 0.04 * hit : 1));
        ctx.translate(-(x + w / 2), -(y + h / 2));
        ctx.fillStyle = right && shown ? GOOD : api.rgba('#ffffff', 0.11);
        api.rrect(ctx, x, y, w, h, 30); ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = right && shown ? GOOD : api.rgba('#ffffff', 0.3);
        api.rrect(ctx, x, y, w, h, 30); ctx.stroke();
        ctx.fillStyle = right && shown ? '#0c3b22' : GOLD;
        api.rrect(ctx, x + 22, y + 22, 80, 80, 20); ctx.fill();
        api.text(ctx, LETTERS[i], x + 62, y + 64, { size: 54, family: api.FONTS.impact, color: right && shown ? GOOD : '#2a1767', shrink: false });
        api.text(ctx, opt, x + 132, y + 64, { size: 60, weight: 800, color: right && shown ? '#0c3b22' : '#ffffff', align: 'left', maxW: w - 260 });
        if (right && shown) {
          ctx.strokeStyle = '#0c3b22'; ctx.lineWidth = 14; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          const c = clamp(prog(t, reveal + 0.1, 0.3));
          ctx.beginPath(); ctx.moveTo(x + w - 110, y + 64);
          ctx.lineTo(x + w - 110 + 26 * Math.min(1, c * 2), y + 64 + 26 * Math.min(1, c * 2));
          if (c > 0.5) ctx.lineTo(x + w - 84 + 50 * (c - 0.5) * 2, y + 90 - 62 * (c - 0.5) * 2);
          ctx.stroke();
        }
        ctx.restore();
      });

      // The fact behind the answer.
      if (shown) {
        const k = ease.outCubic(prog(t, reveal + 0.35, 0.45));
        api.text(ctx, Q.fact, safe.cx, safe.y + 1210, { size: 50, weight: 600, color: api.rgba('#ffffff', 0.92), alpha: k, maxW: safe.w - 40, maxLines: 3, lineHeight: 1.22 });
      }
      ctx.restore();
    });

    // Sign-off.
    if (t >= 15.6) {
      const k = ease.outBack(prog(t, 15.65, 0.5));
      api.text(ctx, 'HOW MANY DID YOU GET?', safe.cx, safe.cy - 60, { size: 150, family: api.FONTS.impact, color: GOLD, alpha: clamp(k), maxLines: 3 });
      api.text(ctx, 'Send it to someone who will get zero.', safe.cx, safe.cy + 210, { size: 54, weight: 700, color: '#ffffff', alpha: ease.outCubic(prog(t, 16.2, 0.4)) });
    }
    api.vignette(ctx, 0.35);
  },
});
