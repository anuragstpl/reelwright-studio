// Sample for the Timeline style: "From wire to pocket".
// One line runs down the frame. The view travels along it from year to year.

const BG = ['#0d1b2a', '#10243a'], LINE = '#f4a259', DIM = '#5b7089', PAPER = '#f1ece1';
const STOPS = [
  { at: 2.0, year: '1876', title: 'A VOICE DOWN A WIRE', line: 'The telephone is patented. Calls need a cable.', icon: 'desk' },
  { at: 5.6, year: '1973', title: 'THE FIRST MOBILE CALL', line: 'Made on a handset the size of a brick.', icon: 'brick' },
  { at: 9.2, year: '1992', title: 'THE FIRST TEXT', line: 'Two words long: "Merry Christmas".', icon: 'text' },
  { at: 12.8, year: '2007', title: 'ALL SCREEN', line: 'The keys disappear. The phone becomes a computer.', icon: 'slab' },
];
const END = 16.4, STEP = 1000;

function icon(ctx, kind, api, k) {
  ctx.lineWidth = 9; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = PAPER; ctx.fillStyle = '#1d3552';
  if (kind === 'desk') {
    api.rrect(ctx, -100, -20, 200, 110, 22); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 36, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-120, -64); ctx.quadraticCurveTo(0, -110 - 6 * Math.sin(k * 6), 120, -64); ctx.stroke();
    ctx.fillStyle = PAPER;
    api.rrect(ctx, -146, -86, 56, 46, 16); ctx.fill();
    api.rrect(ctx, 90, -86, 56, 46, 16); ctx.fill();
  } else if (kind === 'brick') {
    ctx.save(); ctx.rotate(-0.08 + 0.02 * Math.sin(k * 5));
    api.rrect(ctx, -56, -110, 112, 230, 20); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(30, -110); ctx.lineTo(30, -190); ctx.stroke();
    ctx.fillStyle = LINE; api.rrect(ctx, -36, -86, 72, 44, 8); ctx.fill();
    ctx.fillStyle = PAPER;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { ctx.beginPath(); ctx.arc(-26 + c * 26, -14 + r * 30, 7, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  } else if (kind === 'text') {
    api.rrect(ctx, -130, -80, 260, 150, 34); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-60, 70); ctx.lineTo(-88, 116); ctx.lineTo(-10, 70); ctx.fill(); ctx.stroke();
    ctx.fillStyle = LINE;
    const n = Math.floor(api.clamp(k * 1.6) * 3) + 1;
    for (let i = 0; i < Math.min(3, n); i++) { ctx.beginPath(); ctx.arc(-56 + i * 56, -6, 14, 0, Math.PI * 2); ctx.fill(); }
  } else {
    api.rrect(ctx, -74, -140, 148, 280, 30); ctx.fill(); ctx.stroke();
    const cols = ['#f4a259', '#5fb49c', '#e76f51', '#8ecae6', '#ffd166', '#b392ac'];
    cols.forEach((c, i) => {
      const pop = api.ease.outBack(api.clamp(k * 3 - i * 0.25));
      ctx.fillStyle = c;
      api.rrect(ctx, -50 + (i % 2) * 56 + 22 * (1 - pop), -104 + Math.floor(i / 2) * 62 + 22 * (1 - pop), 44 * pop, 44 * pop, 12 * pop); ctx.fill();
    });
  }
}

defineComposition({
  duration: END,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, clamp, lerp } = api;
    api.fill(ctx, BG);
    const railX = safe.x + 96;
    const focusY = safe.y + 330;

    // Where the view is on the line: it eases from one stop to the next.
    let pos = 0;
    STOPS.forEach((s, i) => { if (i > 0) pos += ease.inOutCubic(prog(t, s.at - 0.7, 0.9)); });

    // Title card before the first stop.
    if (t < 2.4) {
      const out = 1 - ease.inCubic(prog(t, 1.75, 0.4));
      api.text(ctx, 'FROM WIRE TO POCKET', safe.cx, safe.cy - 120, { size: 170, family: api.FONTS.impact, color: PAPER, alpha: out * ease.outCubic(prog(t, 0.1, 0.5)), maxLines: 3 });
      api.text(ctx, 'The phone in four dates', safe.cx, safe.cy + 190, { size: 60, family: api.FONTS.serif, weight: 500, color: LINE, alpha: out * ease.outCubic(prog(t, 0.6, 0.5)) });
    }
    const show = ease.outCubic(prog(t, 1.9, 0.6));

    // The line and its ticks.
    ctx.save();
    ctx.globalAlpha = show;
    ctx.strokeStyle = api.rgba(DIM, 0.6); ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(railX, 0); ctx.lineTo(railX, H); ctx.stroke();
    for (let i = -6; i < 40; i++) {
      const y = focusY + (i * STEP) / 6 - pos * STEP;
      if (y < -20 || y > H + 20) continue;
      ctx.strokeStyle = api.rgba(DIM, 0.5); ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(railX - 16, y); ctx.lineTo(railX + 16, y); ctx.stroke();
    }
    ctx.restore();

    STOPS.forEach((s, i) => {
      const y = focusY + (i - pos) * STEP;
      if (y < -500 || y > H + 300) return;
      const near = clamp(1 - Math.abs(i - pos) * 1.6);
      const a = show * lerp(0.28, 1, near);
      const live = ease.outCubic(prog(t, s.at, 0.5));

      ctx.save();
      ctx.globalAlpha = show;
      ctx.fillStyle = near > 0.5 ? LINE : DIM;
      ctx.beginPath(); ctx.arc(railX, y, lerp(14, 26, near), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = BG[0];
      ctx.beginPath(); ctx.arc(railX, y, lerp(5, 10, near), 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      const x = railX + 70;
      api.text(ctx, s.year, x, y - 4, { size: lerp(150, 250, near), family: api.FONTS.impact, color: near > 0.5 ? LINE : DIM, alpha: a, align: 'left', valign: 'middle', shrink: false });
      if (near > 0.02) {
        api.text(ctx, s.title, x, y + 190, { size: 74, weight: 900, color: PAPER, alpha: a * live * near, align: 'left', maxW: safe.x + safe.w - x, maxLines: 2 });
        api.text(ctx, s.line, x, y + 360, { size: 50, family: api.FONTS.serif, weight: 400, color: api.rgba(PAPER, 0.85), alpha: a * ease.outCubic(prog(t, s.at + 0.35, 0.5)) * near, align: 'left', maxW: safe.x + safe.w - x, maxLines: 3, lineHeight: 1.22 });
        ctx.save();
        ctx.globalAlpha = a * near * ease.outCubic(prog(t, s.at + 0.15, 0.5));
        ctx.translate(safe.x + safe.w - 200, y + 680);
        const pop = ease.outBack(prog(t, s.at + 0.15, 0.5));
        ctx.scale(pop * 1.35, pop * 1.35);
        icon(ctx, s.icon, api, clamp((t - s.at) / 3));
        ctx.restore();
      }
    });

    // Progress: which of the four dates we are on.
    STOPS.forEach((s, i) => {
      const on = t >= s.at;
      ctx.fillStyle = on ? LINE : api.rgba(DIM, 0.5);
      api.rrect(ctx, safe.x + i * ((safe.w + 14) / STOPS.length), safe.y + 6, (safe.w + 14) / STOPS.length - 14, 10, 5);
      ctx.globalAlpha = show; ctx.fill(); ctx.globalAlpha = 1;
    });
    api.vignette(ctx, 0.4);
    api.grain(ctx, t, 0.04);
  },
});
