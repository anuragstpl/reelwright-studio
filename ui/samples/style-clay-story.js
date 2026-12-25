// Sample for the Clay story style: two clay characters, two jars and a year of coins, moved like stop motion.

const CAPTIONS = [
  { start: 2.0, end: 4.4, text: 'Rafi and Tara each got one coin a day.' },
  { start: 4.5, end: 6.9, text: 'Rafi spent his. Tara dropped hers in a jar.' },
  { start: 7.1, end: 10.6, text: 'Nothing much changed. For a whole year.' },
  { start: 10.9, end: 14.3, text: 'Then the jar bought a bicycle.' },
];
const TABLE = 1070, RAFI = 285, TARA = 760;
const GOLD = '#f2b632', TERRA = '#d9643a', TEAL = '#2f9e8f';

// A lump of clay: lit from the top left, darker underneath, with one soft highlight.
function lump(ctx, api, x, y, rx, ry, color) {
  ctx.fillStyle = api.radial(ctx, x - rx * 0.35, y - ry * 0.45, 0, Math.max(rx, ry) * 1.7, [api.mix(color, '#ffffff', 0.3), color, api.mix(color, '#000000', 0.38)]);
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath(); ctx.ellipse(x - rx * 0.42, y - ry * 0.5, rx * 0.18, ry * 0.1, -0.6, 0, Math.PI * 2); ctx.fill();
}

function person(ctx, api, x, color, o) {
  const { look = 0, wide = 0, blink = 0, squash = 0 } = o;
  ctx.fillStyle = 'rgba(60,30,10,0.25)';
  ctx.beginPath(); ctx.ellipse(x + 14, TABLE + 4, 150, 26, 0, 0, Math.PI * 2); ctx.fill();
  lump(ctx, api, x, TABLE - 150 + squash * 12, 130 + squash * 8, 160 - squash * 12, color);
  for (const s of [-1, 1]) {
    const ex = x + s * 46, ey = TABLE - 200 + squash * 10, r = 34 + wide * 8;
    lump(ctx, api, ex, ey, r, r * Math.max(0.15, 1 - blink), '#f7f3ea');
    if (blink < 0.6) { ctx.fillStyle = '#1e1a17'; ctx.beginPath(); ctx.arc(ex + look * 12, ey + 2, 13, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.strokeStyle = api.mix(color, '#000000', 0.55); ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath();
  if (wide > 0.5) ctx.ellipse(x, TABLE - 118, 16, 20, 0, 0, Math.PI * 2); else ctx.arc(x, TABLE - 136, 26, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();
}

function jar(ctx, api, x, coins, alpha = 1) {
  const w = 190, h = 250, top = TABLE + 250 - h;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = 'rgba(60,30,10,0.22)';
  ctx.beginPath(); ctx.ellipse(x + 10, TABLE + 254, 120, 20, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < coins; i++) {
    const row = Math.floor(i / 3), cx = x - 54 + (i % 3) * 54 + (row % 2) * 8;
    lump(ctx, api, cx, TABLE + 232 - row * 26, 30, 13, GOLD);
  }
  ctx.fillStyle = 'rgba(210,235,245,0.28)'; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 8;
  api.rrect(ctx, x - w / 2, top, w, h, 34); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  api.rrect(ctx, x - w / 2 + 20, top + 30, 16, h - 90, 8); ctx.fill();
  ctx.restore();
}

function bicycle(ctx, api, x, y, k) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const wx of [-135, 135]) {
    ctx.strokeStyle = '#2d2a28'; ctx.lineWidth = 26;
    ctx.beginPath(); ctx.arc(wx, 0, 100, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(wx, 0, 104, Math.PI * 1.1, Math.PI * 1.5); ctx.stroke();
    lump(ctx, api, wx, 0, 20, 20, '#bdbdbd');
  }
  ctx.strokeStyle = '#e8553d'; ctx.lineWidth = 26;
  ctx.beginPath(); ctx.moveTo(-135, 0); ctx.lineTo(-40, -130); ctx.lineTo(95, -130); ctx.lineTo(10, 0); ctx.lineTo(-135, 0); ctx.moveTo(10, 0); ctx.lineTo(-40, -130); ctx.moveTo(135, 0); ctx.lineTo(85, -175); ctx.stroke();
  ctx.strokeStyle = '#2d2a28'; ctx.lineWidth = 22;
  ctx.beginPath(); ctx.moveTo(-70, -168); ctx.lineTo(-18, -168); ctx.moveTo(50, -188); ctx.lineTo(118, -178); ctx.stroke();
  ctx.restore();
}

defineComposition({
  duration: 18.0,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, clamp, lerp } = api;
    // Stop motion: the picture changes twelve times a second and nothing sits perfectly still.
    const frame = Math.floor(t * 12);
    t = frame / 12;
    const jit = (n) => (api.rand(frame * 31 + n) - 0.5) * 5;
    api.fill(ctx, ['#efe2cc', '#e2d0b3']);
    ctx.fillStyle = api.linear(ctx, 0, TABLE - 40, 0, H, ['#c79a6b', '#9c7248']);
    ctx.fillRect(0, TABLE - 40, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, TABLE - 40, W, 10);

    // Day counter. It races through the year.
    const day = t < 2 ? 1 : t < 7 ? 1 + Math.floor((t - 2) / 1) : Math.round(lerp(6, 365, ease.inOutCubic(prog(t, 7.0, 3.4))));
    if (t >= 1.8 && t < 14.6) {
      const k = clamp(ease.outBack(prog(t, 1.8, 0.4)));
      api.text(ctx, `DAY ${day}`, safe.cx + jit(1), safe.y + 150 + jit(2), { size: 170 * k, family: api.FONTS.round, weight: 700, color: '#5a3b22', shrink: false });
    }

    const pop = prog(t, 10.9, 0.5);
    const amazed = t > 11.2 ? 1 : 0;
    person(ctx, api, RAFI + jit(3), TERRA, { look: t > 7.4 ? 1 : 0, wide: amazed, blink: (t % 2.6) < 0.1 ? 1 : 0, squash: amazed * 0.5 });
    person(ctx, api, TARA + jit(4), TEAL, { look: t > 7.4 ? -0.3 : 0, blink: ((t + 1.1) % 3.1) < 0.1 ? 1 : 0, squash: Math.max(0, Math.sin(prog(t, 11.3, 1.2) * Math.PI * 3)) * 0.8 });

    // Jars. Tara's fills; Rafi's does not.
    const saved = t < 7 ? clamp(Math.floor(t - 2.5), 0, 5) : Math.round(lerp(5, 27, ease.inOutCubic(prog(t, 7.0, 3.4))));
    jar(ctx, api, RAFI + jit(5), 0);
    const shake = t > 10.4 && t < 10.9 ? Math.sin(t * 60) * 10 : 0;
    if (pop < 1) jar(ctx, api, TARA + shake + jit(6), saved, 1 - pop);

    // One coin each per day for five days: his flies away, hers drops in.
    for (let d = 0; d < 5; d++) {
      const k = prog(t, 2.0 + d, 0.9);
      if (k <= 0 || k >= 1) continue;
      const fall = ease.inQuad(clamp((k - 0.35) / 0.65));
      const up = clamp(ease.outBack(clamp(k / 0.3)));
      lump(ctx, api, TARA, lerp(TABLE - 420, TABLE + 150, fall), 34 * up, 34 * up, GOLD);
      lump(ctx, api, RAFI - 520 * fall, TABLE - 420 - 260 * Math.sin(fall * Math.PI) + 200 * fall, 34 * up, 34 * up, GOLD);
    }

    // The jar becomes a bicycle.
    if (pop > 0) {
      for (let i = 0; i < 14; i++) {
        const a = i * 0.45 + 0.3, d = 80 + 330 * ease.outCubic(prog(t, 10.9, 0.9));
        lump(ctx, api, TARA + Math.cos(a) * d, TABLE + 120 + Math.sin(a) * d * 0.7, 16, 16, i % 2 ? GOLD : '#ffffff');
      }
      bicycle(ctx, api, 620 + jit(7), TABLE + 150 + jit(8), clamp(ease.outBack(prog(t, 11.0, 0.6))) * (1 - 0.0 * pop));
    }

    if (t >= 14.6) {
      const k = clamp(ease.outBack(prog(t, 14.7, 0.5)));
      api.text(ctx, 'ONE COIN A DAY', safe.cx + jit(9), safe.y + 150 + jit(10), { size: 150 * k, family: api.FONTS.round, weight: 700, color: '#5a3b22', maxLines: 1 });
      api.text(ctx, 'It never looked like much.', safe.cx, safe.y + 280, { size: 58, family: api.FONTS.round, weight: 500, color: '#7a5636', alpha: prog(t, 15.3, 0.4) });
    }
    api.caption(ctx, t, CAPTIONS, { size: 54, family: api.FONTS.round, weight: 600, color: '#fff8ea', hi: GOLD, bg: 'rgba(70,42,20,0.88)', y: safe.y + safe.h - 30 });
    api.grain(ctx, t, 0.09);
    api.vignette(ctx, 0.28);
  },
});
