// Sample for the Comic panels style: a four-panel strip with speech bubbles and one sound effect.

const INK = '#141414';
const PANELS = [
  { at: 0.3, x: 0, y: 0, w: 1, h: 0.3, bg: '#ffd43b', rot: -0.012 },
  { at: 4.2, x: 0, y: 0.32, w: 0.485, h: 0.34, bg: '#4dabf7', rot: 0.014 },
  { at: 7.4, x: 0.515, y: 0.32, w: 0.485, h: 0.34, bg: '#ff8787', rot: -0.01 },
  { at: 10.6, x: 0, y: 0.68, w: 1, h: 0.32, bg: '#b2f2bb', rot: 0.008 },
];

function person(ctx, x, y, s, mood, shirt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.lineJoin = 'round';
  ctx.fillStyle = shirt;
  ctx.beginPath(); ctx.moveTo(-76, 190); ctx.lineTo(-76, 120); ctx.quadraticCurveTo(-70, 44, 0, 44); ctx.quadraticCurveTo(70, 44, 76, 120); ctx.lineTo(76, 190); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffd8a8';
  ctx.beginPath(); ctx.arc(0, -10, 62, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(0, -24, 64, Math.PI * 1.06, Math.PI * 1.94); ctx.closePath(); ctx.fill();
  if (mood === 'shock') {
    for (const ex of [-22, 22]) {
      ctx.fillStyle = '#ffffff'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(ex, -4, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(ex, -4, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath(); ctx.ellipse(0, 32, 10, 13, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    for (const ex of [-22, 22]) { ctx.beginPath(); ctx.arc(ex, -4, 7, 0, Math.PI * 2); ctx.fill(); }
    ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath();
    if (mood === 'happy') ctx.arc(0, 14, 20, 0.15 * Math.PI, 0.85 * Math.PI); else { ctx.moveTo(-15, 28); ctx.lineTo(15, 28); }
    ctx.stroke();
  }
  ctx.restore();
}

function printer(ctx, api, x, y, s, jam, lt) {
  ctx.save();
  ctx.translate(x + (jam ? Math.sin(lt * 46) * 5 * Math.max(0, 1 - lt / 1.4) : 0), y);
  ctx.scale(s, s);
  ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.lineJoin = 'round';
  // Paper, crumpled when it jams.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  if (jam) { ctx.moveTo(-70, -60); ctx.lineTo(-90, -150); ctx.lineTo(-30, -124); ctx.lineTo(4, -176); ctx.lineTo(40, -120); ctx.lineTo(96, -146); ctx.lineTo(72, -60); }
  else { ctx.moveTo(-70, -60); ctx.lineTo(-70, -150); ctx.lineTo(70, -150); ctx.lineTo(70, -60); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#dee2e6';
  api.rrect(ctx, -140, -70, 280, 150, 20); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#868e96';
  api.rrect(ctx, -104, 20, 208, 30, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = jam && Math.sin(lt * 14) > 0 ? '#ff2d2d' : jam ? '#7a1010' : '#37b24d';
  ctx.beginPath(); ctx.arc(100, -30, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function bubble(ctx, api, str, x, y, w, h, tx, ty, k = 1) {
  if (k <= 0) return;
  const bx = Math.max(x - w / 2 + 60, Math.min(x + w / 2 - 60, tx)), by = Math.max(y - h / 2 + 40, Math.min(y + h / 2 - 40, ty));
  const d = Math.hypot(tx - bx, ty - by) || 1, nx = (-(ty - by) / d) * 26, ny = ((tx - bx) / d) * 26;
  const body = () => api.rrect(ctx, x - w / 2, y - h / 2, w, h, Math.min(h / 2, 56));
  const tail = () => { ctx.beginPath(); ctx.moveTo(bx + nx, by + ny); ctx.lineTo(tx, ty); ctx.lineTo(bx - nx, by - ny); ctx.closePath(); };
  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-x, -y);
  ctx.strokeStyle = INK; ctx.fillStyle = '#ffffff'; ctx.lineWidth = 14; ctx.lineJoin = 'round';
  body(); ctx.stroke(); tail(); ctx.stroke(); body(); ctx.fill(); tail(); ctx.fill();
  api.text(ctx, str, x, y + 2, { size: 50, family: api.FONTS.round, weight: 700, color: INK, maxW: w - 56, maxLines: 3, lineHeight: 1.12 });
  ctx.restore();
}

function tag(ctx, api, str, x, y) {
  const w = api.measure(str, 34, api.FONTS.sans, 800) + 44;
  ctx.fillStyle = '#fff9db'; ctx.strokeStyle = INK; ctx.lineWidth = 6;
  ctx.fillRect(x, y, w, 58); ctx.strokeRect(x, y, w, 58);
  api.text(ctx, str, x + 22, y + 31, { size: 34, weight: 800, color: INK, align: 'left', shrink: false });
}

function burst(ctx, api, str, x, y, r, rot, k) {
  if (k <= 0) return;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(k, k);
  ctx.beginPath();
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, rr = i % 2 ? r * 0.7 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.7); }
  ctx.closePath();
  ctx.fillStyle = '#fff3bf'; ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.lineJoin = 'round';
  ctx.fill(); ctx.stroke();
  api.text(ctx, str, 0, 4, { size: r * 0.5, family: api.FONTS.impact, color: '#e03131', shrink: false });
  ctx.restore();
}

const DRAW = [
  (ctx, api, lt, w, h) => {
    ctx.fillStyle = '#7a4a21'; ctx.fillRect(0, h - 64, w, 64);
    ctx.fillStyle = INK; ctx.fillRect(0, h - 68, w, 8);
    person(ctx, w - 170, h - 236, 1.05, 'flat', '#e8590c');
    tag(ctx, api, 'MONDAY, 8:59', 22, 22);
    bubble(ctx, api, 'One page. That is all I need.', 300, 190, 480, 190, w - 262, h - 258, api.clamp(api.ease.outBack(api.prog(lt, 0.9, 0.4))));
  },
  (ctx, api, lt, w, h) => {
    printer(ctx, api, w / 2 - 10, h - 112, 0.95, true, lt);
    tag(ctx, api, 'THEN', 20, 20);
    burst(ctx, api, 'KRRK!', w / 2 + 56, 160, 140, -0.12, api.clamp(api.ease.outBack(api.prog(lt, 0.25, 0.35))));
  },
  (ctx, api, lt, w, h) => {
    person(ctx, w / 2, h - 170, 1.55, 'shock', '#e8590c');
    // Sweat.
    ctx.fillStyle = '#d0ebff'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
    for (const [dx, dy] of [[-150, -40], [150, -70]]) {
      const y = h - 190 + dy + ((lt * 60) % 40);
      ctx.beginPath(); ctx.moveTo(w / 2 + dx, y - 26); ctx.quadraticCurveTo(w / 2 + dx + 20, y + 14, w / 2 + dx, y + 16); ctx.quadraticCurveTo(w / 2 + dx - 20, y + 14, w / 2 + dx, y - 26); ctx.fill(); ctx.stroke();
    }
    bubble(ctx, api, 'It ATE it.', w / 2, 78, 300, 100, w / 2 + 30, 172, api.clamp(api.ease.outBack(api.prog(lt, 0.6, 0.4))));
  },
  (ctx, api, lt, w, h) => {
    ctx.fillStyle = '#7a4a21'; ctx.fillRect(0, h - 64, w, 64);
    ctx.fillStyle = INK; ctx.fillRect(0, h - 68, w, 8);
    person(ctx, 190, h - 250, 1.1, 'happy', '#e8590c');
    // Laptop.
    ctx.fillStyle = '#495057'; ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.lineJoin = 'round';
    api.rrect(ctx, 300, h - 200, 190, 130, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#a5d8ff'; ctx.fillRect(316, h - 184, 158, 98);
    printer(ctx, api, w - 150, h - 128, 0.6, true, 9);
    tag(ctx, api, '9:47', 22, 22);
    bubble(ctx, api, 'I will just email it.', 482, 122, 370, 124, 262, 172, api.clamp(api.ease.outBack(api.prog(lt, 0.8, 0.4))));
    const e = api.clamp(api.ease.outBack(api.prog(lt, 2.6, 0.4)));
    if (e > 0) {
      ctx.save();
      ctx.translate(w - 104, 52); ctx.rotate(0.05); ctx.scale(e, e);
      ctx.fillStyle = INK; ctx.fillRect(-84, -28, 168, 56);
      api.text(ctx, 'THE END', 0, 3, { size: 34, family: api.FONTS.impact, color: '#ffffff', letterSpacing: 3, shrink: false });
      ctx.restore();
    }
  },
];

defineComposition({
  duration: 16.0,

  render(ctx, t, api) {
    const { safe, ease, prog, clamp, lerp } = api;
    api.fill(ctx, '#f8f1e4');
    const page = { x: safe.x, y: safe.y + 20, w: safe.w, h: safe.h - 40 };

    PANELS.forEach((p, i) => {
      const k = ease.outBack(prog(t, p.at, 0.5));
      if (k <= 0) return;
      const x = page.x + p.x * page.w, y = page.y + p.y * page.h, w = p.w * page.w, h = p.h * page.h;
      ctx.save();
      ctx.globalAlpha = clamp(k * 1.6);
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(p.rot + (1 - clamp(k)) * 0.1);
      ctx.scale(lerp(0.6, 1, k), lerp(0.6, 1, k));
      ctx.translate(-w / 2, -h / 2);
      ctx.fillStyle = INK; ctx.fillRect(12, 12, w, h);
      ctx.fillStyle = p.bg; ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
      // Halftone dots, heavier toward the bottom.
      ctx.fillStyle = 'rgba(0,0,0,0.09)';
      ctx.beginPath();
      for (let yy = 0, row = 0; yy < h; yy += 22, row++) {
        const r = 2 + 6 * (yy / h);
        for (let xx = (row % 2) * 11; xx < w; xx += 22) { ctx.moveTo(xx + r, yy); ctx.arc(xx, yy, r, 0, Math.PI * 2); }
      }
      ctx.fill();
      DRAW[i](ctx, api, t - p.at, w, h);
      ctx.restore();
      ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.strokeRect(0, 0, w, h);
      ctx.restore();
    });
    api.grain(ctx, t, 0.04);
  },
});
