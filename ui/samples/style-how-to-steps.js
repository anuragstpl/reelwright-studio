// Sample for the Step by step style: "Overnight oats in four steps".
// A step tracker stays at the top; one jar fills up as the steps go by.

const BG = '#f3f7ec', INK = '#1e2a1c', GREEN = '#3f8f4f', CREAM = '#fffaf0';
const STEPS = [
  { at: 2.2, title: 'Half a cup of oats', note: 'Rolled oats, not instant.' },
  { at: 5.4, title: 'Cover with milk', note: 'Any milk. About the same amount.' },
  { at: 8.6, title: 'A spoon of chia, then stir', note: 'It thickens while you sleep.' },
  { at: 11.8, title: 'Lid on. Fridge overnight.', note: 'Six hours is enough.' },
];
const DONE = 15.0;

defineComposition({
  duration: 18.0,

  setup(api) {
    const r = api.rng('oats');
    return {
      flakes: Array.from({ length: 70 }, () => ({ x: r(), y: r(), w: 16 + r() * 16, a: r() * 3 })),
      seeds: Array.from({ length: 60 }, () => ({ x: r(), y: r() })),
    };
  },

  render(ctx, t, api, state) {
    const { W, H, safe, ease, prog, clamp, lerp } = api;
    api.fill(ctx, BG);
    ctx.fillStyle = '#e3ecd7';
    ctx.beginPath(); ctx.ellipse(safe.cx, safe.y + 1180, 560, 150, 0, 0, Math.PI * 2); ctx.fill();

    const current = STEPS.reduce((n, s, i) => (t >= s.at ? i : n), -1);
    const done = t >= DONE;

    // Title, then the tracker takes its place.
    const titleOut = 1 - ease.inCubic(prog(t, 1.8, 0.35));
    if (t < 2.3) {
      api.text(ctx, 'OVERNIGHT OATS', safe.cx, safe.y + 150, { size: 150, family: api.FONTS.impact, color: INK, alpha: titleOut * ease.outCubic(prog(t, 0.1, 0.4)) });
      api.text(ctx, '4 steps. 2 minutes tonight.', safe.cx, safe.y + 300, { size: 60, family: api.FONTS.round, weight: 600, color: GREEN, alpha: titleOut * ease.outCubic(prog(t, 0.5, 0.4)) });
    }
    const track = ease.outCubic(prog(t, 2.0, 0.5));
    const gap = (safe.w - 150) / (STEPS.length - 1);
    ctx.save();
    ctx.globalAlpha = track;
    ctx.strokeStyle = '#cfdcc3'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(safe.x + 75, safe.y + 90); ctx.lineTo(safe.x + 75 + gap * 3, safe.y + 90); ctx.stroke();
    const filled = clamp(STEPS.reduce((n, s, i) => n + (i > 0 ? ease.inOutCubic(prog(t, s.at - 0.3, 0.5)) : 0), 0) / 3);
    ctx.strokeStyle = GREEN;
    ctx.beginPath(); ctx.moveTo(safe.x + 75, safe.y + 90); ctx.lineTo(safe.x + 75 + gap * 3 * filled, safe.y + 90); ctx.stroke();
    STEPS.forEach((s, i) => {
      const x = safe.x + 75 + gap * i;
      const passed = i < current || done, here = i === current && !done;
      const pulse = here ? 1 + 0.06 * Math.sin((t - s.at) * 5) : 1;
      ctx.fillStyle = passed || here ? GREEN : CREAM;
      ctx.strokeStyle = passed || here ? GREEN : '#cfdcc3'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(x, safe.y + 90, 46 * pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (passed) {
        ctx.strokeStyle = CREAM; ctx.lineWidth = 10; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(x - 20, safe.y + 92); ctx.lineTo(x - 5, safe.y + 108); ctx.lineTo(x + 22, safe.y + 74); ctx.stroke();
      } else {
        api.text(ctx, String(i + 1), x, safe.y + 93, { size: 54, family: api.FONTS.round, weight: 700, color: here ? CREAM : '#9fb090', shrink: false });
      }
    });
    ctx.restore();

    // The jar. Each step adds to what is inside.
    const jar = { x: safe.cx - 220, y: safe.y + 250, w: 440, h: 600 };
    const oats = ease.outCubic(prog(t, STEPS[0].at + 0.3, 1.2));
    const milk = ease.inOutCubic(prog(t, STEPS[1].at + 0.3, 1.5));
    const chia = prog(t, STEPS[2].at + 0.3, 0.9);
    const stir = clamp(prog(t, STEPS[2].at + 1.1, 1.6));
    const lid = ease.outBounce(prog(t, STEPS[3].at + 0.3, 0.7));
    const enter = ease.outBack(prog(t, 1.9, 0.6));
    ctx.save();
    ctx.translate(safe.cx, jar.y + jar.h);
    ctx.scale(enter, enter);
    ctx.rotate(Math.sin(stir * Math.PI * 6) * 0.025 * (1 - stir));
    ctx.translate(-safe.cx, -(jar.y + jar.h));
    ctx.save();
    api.rrect(ctx, jar.x, jar.y, jar.w, jar.h, 56); ctx.clip();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(jar.x, jar.y, jar.w, jar.h);
    const milkTop = jar.y + jar.h - 60 - 350 * milk;
    ctx.fillStyle = '#fbf3df';
    ctx.beginPath(); ctx.moveTo(jar.x, jar.y + jar.h);
    for (let x = 0; x <= jar.w; x += 20) ctx.lineTo(jar.x + x, milkTop + Math.sin(x / 40 + t * 3) * 7 * (milk < 1 ? 1 : 0.3));
    ctx.lineTo(jar.x + jar.w, jar.y + jar.h); ctx.closePath();
    if (milk > 0) ctx.fill();
    const oatsTop = jar.y + jar.h - 230 * oats - 130 * milk * 0.5;
    for (const f of state.flakes) {
      const y = lerp(jar.y - 80, oatsTop + f.y * (jar.y + jar.h - oatsTop - 24), clamp(oats * 1.4 - f.y * 0.4));
      ctx.save();
      ctx.translate(jar.x + 24 + f.x * (jar.w - 48) + Math.sin(stir * 12 + f.a) * 16 * Math.sin(stir * Math.PI), y);
      ctx.rotate(f.a + stir * 3);
      ctx.fillStyle = '#e2c48d'; ctx.strokeStyle = '#c9a567'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 0, f.w, f.w * 0.55, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (chia > 0) {
      ctx.fillStyle = '#2b2a28';
      state.seeds.forEach((s, i) => {
        const drop = clamp(chia * 1.6 - (i / state.seeds.length) * 0.6);
        const y = lerp(jar.y - 30, milkTop + 16 + s.y * (jar.y + jar.h - milkTop - 40), ease.outCubic(drop));
        ctx.beginPath(); ctx.arc(jar.x + 24 + s.x * (jar.w - 48) + Math.sin(stir * 10 + i) * 12 * Math.sin(stir * Math.PI), y, 5, 0, Math.PI * 2); ctx.fill();
      });
    }
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 11;
    api.rrect(ctx, jar.x, jar.y, jar.w, jar.h, 56); ctx.stroke();
    ctx.strokeStyle = api.rgba('#ffffff', 0.9); ctx.lineWidth = 14; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(jar.x + 44, jar.y + 80); ctx.lineTo(jar.x + 44, jar.y + 250); ctx.stroke();
    if (t >= STEPS[3].at + 0.3) {
      const y = lerp(jar.y - 420, jar.y - 44, lid);
      ctx.fillStyle = GREEN; ctx.strokeStyle = INK; ctx.lineWidth = 11;
      api.rrect(ctx, jar.x - 22, y, jar.w + 44, 74, 22); ctx.fill(); ctx.stroke();
    }
    ctx.restore();

    // Moon and z's while it sits in the fridge.
    const night = ease.outCubic(prog(t, STEPS[3].at + 1.2, 0.6)) * (1 - prog(t, DONE - 0.2, 0.3));
    if (night > 0) {
      ctx.save(); ctx.globalAlpha = night;
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(safe.x + 150, jar.y + 60, 62, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = BG;
      ctx.beginPath(); ctx.arc(safe.x + 178, jar.y + 44, 54, 0, Math.PI * 2); ctx.fill();
      ['z', 'z', 'z'].forEach((z, i) => api.text(ctx, z, safe.x + safe.w - 170 + i * 44, jar.y + 110 - i * 52 - 10 * Math.sin(t * 2 + i), { size: 60 + i * 22, family: api.FONTS.round, weight: 700, color: GREEN, shrink: false }));
      ctx.restore();
    }

    // The step being done, on a card under the jar.
    STEPS.forEach((s, i) => {
      const next = STEPS[i + 1] ? STEPS[i + 1].at : DONE;
      if (t < s.at || t >= next + 0.05) return;
      const k = ease.outCubic(prog(t, s.at, 0.4)), out = 1 - ease.inCubic(prog(t, next - 0.25, 0.25));
      const y = safe.y + 960 + (1 - k) * 60;
      ctx.save();
      ctx.globalAlpha = k * out;
      api.shadow(ctx, 'rgba(30,42,28,0.16)', 40, 0, 16);
      ctx.fillStyle = CREAM;
      api.rrect(ctx, safe.x + 10, y, safe.w - 20, 300, 40); ctx.fill();
      api.noShadow(ctx);
      ctx.fillStyle = GREEN;
      api.rrect(ctx, safe.x + 44, y + 40, 178, 56, 28); ctx.fill();
      api.text(ctx, `STEP ${i + 1}`, safe.x + 133, y + 69, { size: 34, weight: 900, color: CREAM, letterSpacing: 2, shrink: false });
      api.text(ctx, s.title, safe.x + 44, y + 160, { size: 68, family: api.FONTS.round, weight: 700, color: INK, align: 'left', maxW: safe.w - 110, maxLines: 1 });
      api.text(ctx, s.note, safe.x + 44, y + 246, { size: 44, weight: 500, color: '#5d6b58', align: 'left', maxW: safe.w - 110 });
      ctx.restore();
    });

    if (done) {
      const k = ease.outBack(prog(t, DONE + 0.1, 0.5));
      api.text(ctx, 'BREAKFAST IS READY', safe.cx, safe.y + 1040, { size: 124, family: api.FONTS.impact, color: INK, alpha: clamp(k), maxLines: 2 });
      api.text(ctx, 'Add fruit in the morning. Eat it cold.', safe.cx, safe.y + 1230, { size: 52, family: api.FONTS.round, weight: 600, color: GREEN, alpha: ease.outCubic(prog(t, DONE + 0.6, 0.4)) });
    }
  },
});
