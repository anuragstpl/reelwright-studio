// Sample for the Before and after style: one desk drawn twice, with a wipe between the two.

const STEPS = ['Clear the surface', 'One tray for paper', 'Light from the side'];
const ACCENT = '#ffd166', INK = '#1b1b22';

// The same desk in two states. Everything sits in a 1080 x 1920 frame.
function desk(ctx, api, after, t) {
  const { W, H } = api;
  ctx.fillStyle = after ? '#f1dcc0' : '#8b8d97';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = after ? '#d9b38c' : '#6e7079';
  ctx.fillRect(0, 1260, W, H - 1260);
  if (after) {
    ctx.fillStyle = api.radial(ctx, 160, 560, 0, 950, ['rgba(255,246,205,0.8)', 'rgba(255,246,205,0)']);
    ctx.fillRect(0, 0, W, H);
  }
  // A picture on the wall.
  ctx.fillStyle = after ? '#2f6f5e' : '#5b5d66';
  api.rrect(ctx, 640, 420, 260, 320, 10); ctx.fill();
  ctx.fillStyle = after ? '#f6efe1' : '#777983';
  api.rrect(ctx, 666, 446, 208, 268, 4); ctx.fill();
  if (after) { ctx.fillStyle = '#e8553d'; ctx.beginPath(); ctx.arc(770, 566, 56, 0, Math.PI * 2); ctx.fill(); }
  // Desk and legs.
  ctx.fillStyle = after ? '#8a5a3b' : '#5d4a3f';
  api.rrect(ctx, 60, 1090, 960, 64, 14); ctx.fill();
  ctx.fillRect(110, 1150, 40, 330);
  ctx.fillRect(930, 1150, 40, 330);
  // Monitor.
  ctx.fillStyle = '#22232b';
  api.rrect(ctx, 330, 720, 440, 290, 18); ctx.fill();
  ctx.fillRect(520, 1010, 60, 60);
  api.rrect(ctx, 440, 1064, 220, 26, 10); ctx.fill();
  ctx.fillStyle = after ? '#9bd1ff' : '#3b3d48';
  api.rrect(ctx, 348, 738, 404, 254, 8); ctx.fill();
  if (after) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 3; i++) { api.rrect(ctx, 380, 780 + i * 44, 240 - i * 50, 18, 9); ctx.fill(); }
    // Paper tray, plant.
    ctx.fillStyle = '#2b2d36';
    api.rrect(ctx, 110, 1040, 200, 50, 8); ctx.fill();
    ctx.fillStyle = '#ffffff';
    api.rrect(ctx, 122, 1022, 176, 22, 4); ctx.fill();
    ctx.fillStyle = '#3d9a6a';
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.translate(875, 1004);
      ctx.rotate(-1 + i * 0.5 + Math.sin(t * 1.2 + i) * 0.03);
      ctx.beginPath(); ctx.ellipse(0, -80, 26, 84, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#c96f4a';
    api.rrect(ctx, 820, 1000, 110, 90, 12); ctx.fill();
  } else {
    // Sticky notes on the screen, paper everywhere, old mugs and a loose cable.
    const n = api.rng('notes');
    for (let i = 0; i < 7; i++) {
      ctx.save();
      ctx.translate(350 + n() * 400, 750 + n() * 230);
      ctx.rotate((n() - 0.5) * 0.7);
      ctx.fillStyle = ['#d9c35a', '#c98f8f', '#8fb0c9'][i % 3];
      ctx.fillRect(-34, -34, 68, 68);
      ctx.restore();
    }
    const r = api.rng('mess');
    for (let i = 0; i < 16; i++) {
      ctx.save();
      ctx.translate(100 + r() * 880, 1020 + r() * 70 + (i > 11 ? 340 : 0));
      ctx.rotate((r() - 0.5) * 1.6);
      ctx.fillStyle = i % 4 ? '#c9c9cf' : '#a9a9b3';
      ctx.fillRect(-70, -48, 140, 96);
      ctx.restore();
    }
    ctx.fillStyle = '#4a4c57';
    for (let i = 0; i < 3; i++) { api.rrect(ctx, 150 + i * 330, 1010 - (i % 2) * 14, 64, 82, 10); ctx.fill(); }
    ctx.strokeStyle = '#33343c';
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(560, 1090); ctx.bezierCurveTo(700, 1300, 300, 1250, 420, 1480); ctx.stroke();
  }
}

defineComposition({
  duration: 15.0,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, clamp } = api;
    // The handle crosses half way, waits, then finishes.
    const wipe = 0.5 * ease.inOutCubic(prog(t, 3.6, 1.2)) + 0.5 * ease.inOutCubic(prog(t, 7.2, 1.2));
    const x = (1 - wipe) * W;
    desk(ctx, api, false, t);
    if (wipe > 0) {
      ctx.save();
      ctx.beginPath(); ctx.rect(x, 0, W - x, H); ctx.clip();
      desk(ctx, api, true, t);
      ctx.restore();
    }
    if (wipe > 0 && wipe < 1) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 5, 0, 10, H);
      api.shadow(ctx, 'rgba(0,0,0,0.35)', 24, 0, 8);
      ctx.beginPath(); ctx.arc(x, safe.cy, 56, 0, Math.PI * 2); ctx.fill();
      api.noShadow(ctx);
      ctx.fillStyle = INK;
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(x + d * 34, safe.cy); ctx.lineTo(x + d * 12, safe.cy - 20); ctx.lineTo(x + d * 12, safe.cy + 20); ctx.closePath(); ctx.fill();
      }
    }

    const chip = (label, cx, a, bg, fg) => {
      if (a <= 0) return;
      ctx.save();
      ctx.globalAlpha = clamp(a);
      ctx.fillStyle = bg;
      api.rrect(ctx, cx - 150, safe.y + 60, 300, 84, 42); ctx.fill();
      api.text(ctx, label, cx, safe.y + 104, { size: 46, weight: 900, color: fg, letterSpacing: 4, shrink: false });
      ctx.restore();
    };
    chip('BEFORE', safe.x + 170, ease.outCubic(prog(t, 1.7, 0.4)) * (1 - prog(t, 7.5, 0.5)), INK, '#ffffff');
    chip('AFTER', safe.x + safe.w - 170, prog(t, 4.3, 0.4) * (1 - prog(t, 12.7, 0.3)), ACCENT, INK);

    // Hook over a dark scrim.
    if (t < 1.9) {
      const out = 1 - ease.inCubic(prog(t, 1.5, 0.35));
      ctx.fillStyle = api.rgba('#101014', 0.78 * out);
      ctx.fillRect(0, 0, W, H);
      api.text(ctx, 'SAME DESK. TEN MINUTES.', safe.cx, safe.cy - 60, { size: 190, family: api.FONTS.impact, color: '#ffffff', alpha: out * clamp(ease.outBack(prog(t, 0.05, 0.45))), maxLines: 3 });
    }

    // What changed.
    STEPS.forEach((s, i) => {
      const k = clamp(ease.outBack(api.stagger(i, t, 9.0, 0.5, 0.45)));
      if (k <= 0) return;
      const y = 1206 + i * 104;
      ctx.save();
      ctx.globalAlpha = k * (1 - prog(t, 12.7, 0.3));
      ctx.translate((1 - k) * -200, 0);
      api.shadow(ctx, 'rgba(0,0,0,0.25)', 20, 0, 8);
      ctx.fillStyle = INK;
      api.rrect(ctx, safe.x, y, 640, 86, 43); ctx.fill();
      api.noShadow(ctx);
      ctx.fillStyle = ACCENT;
      ctx.beginPath(); ctx.arc(safe.x + 46, y + 43, 30, 0, Math.PI * 2); ctx.fill();
      api.text(ctx, String(i + 1), safe.x + 46, y + 46, { size: 38, family: api.FONTS.impact, color: INK, shrink: false });
      api.text(ctx, s, safe.x + 96, y + 45, { size: 44, weight: 700, color: '#ffffff', align: 'left', maxW: 520, maxLines: 1 });
      ctx.restore();
    });

    // Sign-off.
    if (t >= 13.0) {
      const k = clamp(ease.outBack(prog(t, 13.05, 0.5)));
      api.text(ctx, 'TEN MINUTES', safe.cx, safe.y + 150, { size: 190, family: api.FONTS.impact, color: INK, alpha: k, maxLines: 1 });
      const s = ease.outCubic(prog(t, 13.5, 0.4));
      ctx.save();
      ctx.globalAlpha = s;
      ctx.fillStyle = INK;
      api.rrect(ctx, safe.cx - 330, safe.y + 250, 660, 96, 48); ctx.fill();
      api.text(ctx, 'Start with the surface.', safe.cx, safe.y + 300, { size: 52, weight: 700, color: '#ffffff', maxW: 600, maxLines: 1 });
      ctx.restore();
    }
  },
});
