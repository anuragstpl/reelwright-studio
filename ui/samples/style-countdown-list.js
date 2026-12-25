// Sample for the Countdown list style: "3 easy morning wins".
// One full-frame card per item, a giant number, a segmented progress bar that fills.

const INK = '#15151a';
const ITEMS = [
  { n: 3, start: 2.2, end: 5.6, color: '#ffb84d', dark: '#e0962a', title: 'LAY OUT CLOTHES TONIGHT', line: 'One less decision before coffee.', draw: shirt },
  { n: 2, start: 5.6, end: 9.0, color: '#4dabf7', dark: '#2f8bd8', title: 'WATER BEFORE COFFEE', line: 'A full glass, first thing.', draw: glass },
  { n: 1, start: 9.0, end: 13.0, color: '#59d98e', dark: '#35b56b', title: 'TEN MINUTES, NO PHONE', line: 'Let your head wake up first.', draw: phone },
];
const HOOK = { start: 0, end: 2.2, color: '#ff5d5d' };

function shirt(ctx, k) {
  ctx.fillStyle = '#fff6e5';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-70, -120); ctx.lineTo(-170, -70); ctx.lineTo(-130, 10); ctx.lineTo(-90, -10); ctx.lineTo(-90, 130);
  ctx.lineTo(90, 130); ctx.lineTo(90, -10); ctx.lineTo(130, 10); ctx.lineTo(170, -70); ctx.lineTo(70, -120);
  ctx.quadraticCurveTo(0, -70, -70, -120);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ff5d5d';
  ctx.beginPath(); ctx.arc(0, 20, 26 + 4 * Math.sin(k * 6), 0, Math.PI * 2); ctx.fill();
}
function glass(ctx, k, api) {
  ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.lineJoin = 'round';
  const level = api.ease.outCubic(api.clamp(k * 1.4));
  ctx.save();
  ctx.beginPath(); ctx.moveTo(-80, -130); ctx.lineTo(80, -130); ctx.lineTo(60, 130); ctx.lineTo(-60, 130); ctx.closePath();
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.clip();
  ctx.fillStyle = '#bfe3f2';
  const top = 130 - 220 * level;
  ctx.beginPath(); ctx.moveTo(-90, 140);
  for (let x = -90; x <= 90; x += 10) ctx.lineTo(x, top + Math.sin(x / 22 + k * 9) * 6);
  ctx.lineTo(90, 140); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(-80, -130); ctx.lineTo(80, -130); ctx.lineTo(60, 130); ctx.lineTo(-60, 130); ctx.closePath(); ctx.stroke();
}
function phone(ctx, k, api) {
  ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.lineJoin = 'round';
  ctx.save();
  ctx.rotate(-0.12 + 0.03 * Math.sin(k * 5));
  ctx.fillStyle = '#2b2f3a'; api.rrect(ctx, -84, -150, 168, 300, 28); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#12141a'; api.rrect(ctx, -66, -126, 132, 252, 12); ctx.fill();
  api.text(ctx, 'z', -22, 10 - 14 * Math.sin(k * 3), { size: 70, family: api.FONTS.round, weight: 700, color: '#ffe66d', shrink: false });
  api.text(ctx, 'z', 14, -40 - 14 * Math.sin(k * 3 + 1), { size: 48, family: api.FONTS.round, weight: 700, color: '#ffe66d', shrink: false });
  api.text(ctx, 'z', 38, -76 - 14 * Math.sin(k * 3 + 2), { size: 34, family: api.FONTS.round, weight: 700, color: '#ffe66d', shrink: false });
  ctx.restore();
}

defineComposition({
  duration: 13.0,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, clamp } = api;
    const idx = ITEMS.findIndex((it) => t >= it.start && t < it.end);
    const item = idx >= 0 ? ITEMS[idx] : null;

    // Cards: the current one slides over the previous from the right.
    const under = idx > 0 ? ITEMS[idx - 1].color : HOOK.color;
    api.fill(ctx, item ? under : HOOK.color);
    const slide = item ? ease.outCubic(prog(t, item.start, 0.3)) : 1;
    if (item) { ctx.fillStyle = item.color; ctx.fillRect(W * (1 - slide), 0, W, H); }

    if (!item) {
      // Hook card.
      api.words(ctx, '3 EASY MORNING WINS', safe.x, safe.cy - 60, { size: 270, family: api.FONTS.impact, color: '#ffffff', align: 'left', maxW: safe.w, maxLines: 3, lineHeight: 0.98 },
        (i) => { const k = api.spring(api.stagger(i, t, 0.1, 0.1, 0.45), 0.5); return { a: clamp(k * 3), dy: (1 - k) * 110, color: i === 0 ? '#ffe66d' : '#ffffff' }; });
      api.text(ctx, 'Number one takes ten minutes.', safe.x, safe.cy + 420, { size: 54, weight: 600, color: api.rgba('#ffffff', 0.85 * prog(t, 0.9, 0.3)), align: 'left', shrink: false });
    } else {
      const ox = W * (1 - slide);
      ctx.save();
      ctx.translate(ox, 0);
      const local = t - item.start;

      // The giant number rolls up into place, partly cropped by the left edge.
      const roll = ease.outCubic(prog(t, item.start + 0.05, 0.35));
      ctx.save();
      ctx.beginPath(); ctx.rect(0, safe.y + 40, W, 560); ctx.clip();
      api.text(ctx, String(item.n), safe.x - 30, safe.y + 320 + (1 - roll) * 560, { size: 620, family: api.FONTS.impact, color: item.dark, align: 'left', shrink: false });
      ctx.restore();

      // Title, word by word, then the one-line explanation.
      api.words(ctx, item.title, safe.x, safe.y + 640, { size: 132, weight: 900, color: INK, align: 'left', valign: 'top', maxW: safe.w, maxLines: 3, lineHeight: 1.0 },
        (i) => { const k = ease.outCubic(api.stagger(i, t, item.start + 0.4, 0.07, 0.3)); return { a: k, dy: (1 - k) * 50 }; });
      api.text(ctx, item.line, safe.x, safe.y + 1070, { size: 52, weight: 600, color: api.rgba(INK, 0.8 * prog(t, item.start + 0.9, 0.3)), align: 'left', valign: 'top', shrink: false });

      // The object pops in beside the number and keeps a small idle move.
      const pop = api.spring(prog(t, item.start + 0.5, 0.5), 0.6);
      ctx.save();
      ctx.translate(safe.x + safe.w - 210, safe.y + 330 + Math.sin(local * 2.2) * 8);
      ctx.scale(pop, pop);
      item.draw(ctx, local, api);
      ctx.restore();
      ctx.restore();
    }

    // Progress: one segment per item; the current one fills over its time.
    const segW = (safe.w - 20) / ITEMS.length;
    ITEMS.forEach((it, i) => {
      const x = safe.x + i * (segW + 10), y = safe.y + 4;
      const done = t >= it.end ? 1 : t < it.start ? 0 : (t - it.start) / (it.end - it.start);
      ctx.fillStyle = api.rgba(item ? INK : '#ffffff', 0.25);
      api.rrect(ctx, x, y, segW, 12, 6); ctx.fill();
      ctx.fillStyle = item ? INK : '#ffffff';
      api.rrect(ctx, x, y, segW * done, 12, 6); ctx.fill();
    });
  },
});
