// Sample for the Chat story style: "Wrong number".
// A message thread that types itself out. The thread scrolls up as it grows.

const THEM = '#eceef3', ME = '#2f6bff', INK = '#14161c';
const MSGS = [
  { at: 1.2, who: 'them', text: "Hi Priya, it's Dad. New phone. Did the cake arrive?" },
  { at: 3.9, who: 'me', text: "I think you have the wrong number. I'm not Priya." },
  { at: 6.3, who: 'them', text: "Oh. Sorry! It's her birthday today." },
  { at: 8.6, who: 'me', text: 'Then wish her a happy birthday from a stranger.' },
  { at: 11.2, who: 'them', text: 'She says thank you, stranger.' },
  { at: 13.2, who: 'them', text: 'She also says you get the last slice.' },
  { at: 15.6, who: 'me', text: 'Best wrong number ever.' },
];
const SIZE = 50, PAD_X = 34, PAD_Y = 26, GAP = 22, LINE = 1.22;

defineComposition({
  duration: 18.0,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, clamp } = api;
    api.fill(ctx, ['#1b2140', '#0d1024']);

    // The phone screen: a tall card inside the safe area.
    const card = { x: safe.x + 6, y: safe.y + 110, w: safe.w - 12, h: safe.h - 150 };
    const head = 150;
    const titleK = ease.outCubic(prog(t, 0.1, 0.6));
    api.text(ctx, 'WRONG NUMBER', safe.cx, safe.y + 44, { size: 74, family: api.FONTS.impact, color: '#ffd166', alpha: titleK, letterSpacing: 4, shrink: false });

    ctx.save();
    ctx.globalAlpha = ease.outCubic(prog(t, 0.2, 0.5));
    api.shadow(ctx, 'rgba(0,0,0,0.45)', 60, 0, 24);
    ctx.fillStyle = '#ffffff';
    api.rrect(ctx, card.x, card.y, card.w, card.h, 54);
    ctx.fill();
    api.noShadow(ctx);
    api.rrect(ctx, card.x, card.y, card.w, card.h, 54);
    ctx.clip();

    // Header: who is writing.
    ctx.fillStyle = '#f5f6f9';
    ctx.fillRect(card.x, card.y, card.w, head);
    ctx.fillStyle = '#d9dce5';
    ctx.fillRect(card.x, card.y + head - 2, card.w, 2);
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.arc(card.x + 86, card.y + head / 2, 42, 0, Math.PI * 2); ctx.fill();
    api.text(ctx, '?', card.x + 86, card.y + head / 2 + 2, { size: 54, family: api.FONTS.round, weight: 700, color: INK, shrink: false });
    api.text(ctx, 'Unknown number', card.x + 150, card.y + head / 2 - 16, { size: 44, weight: 800, color: INK, align: 'left', shrink: false });
    api.text(ctx, 'now', card.x + 150, card.y + head / 2 + 30, { size: 30, weight: 500, color: '#7b8194', align: 'left', shrink: false });

    // Lay the thread out from the top, then slide it up when it outgrows the screen.
    const maxW = card.w * 0.72;
    api.font(ctx, SIZE, api.FONTS.sans, 500);
    const rows = [];
    let y = 0;
    for (const m of MSGS) {
      if (t < m.at - (m.who === 'them' ? 1.0 : 0)) break;
      const typing = t < m.at;
      const k = typing ? ease.outBack(prog(t, m.at - 1.0, 0.25)) : ease.outBack(prog(t, m.at, 0.3));
      const lines = typing ? ['...'] : api.wrap(ctx, m.text, maxW - PAD_X * 2);
      const w = typing ? 150 : Math.max(...lines.map((l) => ctx.measureText(l).width)) + PAD_X * 2;
      const h = (typing ? SIZE : lines.length * SIZE * LINE) + PAD_Y * 2;
      rows.push({ m, typing, k, lines, w, h, y });
      y += (h + GAP) * clamp(k);
    }
    const room = card.h - head - 60;
    const scroll = Math.max(0, y - room);
    ctx.beginPath(); ctx.rect(card.x, card.y + head, card.w, card.h - head); ctx.clip();
    for (const r of rows) {
      const mine = r.m.who === 'me';
      const x = mine ? card.x + card.w - 34 - r.w : card.x + 34;
      const top = card.y + head + 36 + r.y - scroll;
      ctx.save();
      ctx.translate(mine ? x + r.w : x, top + r.h);
      ctx.scale(r.k, r.k);
      ctx.translate(mine ? -(x + r.w) : -x, -(top + r.h));
      ctx.fillStyle = mine ? ME : THEM;
      api.rrect(ctx, x, top, r.w, r.h, 38);
      ctx.fill();
      if (r.typing) {
        for (let i = 0; i < 3; i++) {
          const bob = Math.sin(t * 9 - i * 0.9) * 7;
          ctx.fillStyle = api.rgba('#5b6275', 0.55 + 0.35 * Math.sin(t * 9 - i * 0.9));
          ctx.beginPath(); ctx.arc(x + 45 + i * 30, top + r.h / 2 + bob, 10, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        r.lines.forEach((line, i) => api.text(ctx, line, x + PAD_X, top + PAD_Y + SIZE * LINE * (i + 0.5), { size: SIZE, weight: 500, color: mine ? '#ffffff' : INK, align: 'left', maxW: 2000, shrink: false }));
      }
      ctx.restore();
    }
    ctx.restore();
    api.grain(ctx, t, 0.03);
  },
});
