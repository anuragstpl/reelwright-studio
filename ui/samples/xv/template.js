// Preview sample for a style of the explainer-video collection. The Studio puts `const STYLE = {...}`
// (title, group, tagline, what it is best for, palette) in front of this file. The preview shows the
// style's palette, a moving motif for its group and its three uses. It is drawn by the Studio; it is
// not the original project's 3D film.

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h) => { const [r, g, b] = rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const sat = (h) => { const [r, g, b] = rgb(h), hi = Math.max(r, g, b); return hi ? (hi - Math.min(r, g, b)) / hi : 0; };
const PAL = STYLE.palette.length >= 3 ? STYLE.palette : ['#14161f', '#2a2f45', '#f4f1ea', '#ffb454', '#59c3c3'];
const BG = [PAL[0], PAL[1]];
const far = [...PAL].sort((a, b) => Math.abs(lum(b) - lum(PAL[0])) - Math.abs(lum(a) - lum(PAL[0])))[0];
const INK = Math.abs(lum(far) - lum(PAL[0])) > 0.45 ? far : lum(PAL[0]) < 0.5 ? '#ffffff' : '#101014';
const vivid = PAL.filter((c) => c !== PAL[0] && c !== INK).sort((a, b) => sat(b) - sat(a));
const A1 = vivid[0] || INK, A2 = vivid[1] || A1;
const on = (c) => (lum(c) > 0.55 ? '#101014' : '#ffffff');   // readable text on top of colour c
const POINTS = STYLE.best.slice(0, 3);
const DEFAULT = [0, 2.6, ...POINTS.map((_, i) => 2.6 * (i + 2)), 2.6 * (POINTS.length + 1) + 3.6];

// One motif per group of the collection. Each draws around 0,0 in a box about 760 wide and 520 tall.
const MOTIF = {
  '01': (ctx, api, t) => { // product launch: a device with its screen filling in
    ctx.rotate(Math.sin(t * 0.8) * 0.05);
    api.shadow(ctx, 'rgba(0,0,0,0.35)', 50, 0, 26);
    ctx.fillStyle = INK; api.rrect(ctx, -170, -270, 340, 540, 46); ctx.fill();
    api.noShadow(ctx);
    ctx.fillStyle = api.linear(ctx, 0, -250, 0, 250, [A1, A2]); api.rrect(ctx, -152, -252, 304, 504, 32); ctx.fill();
    for (let i = 0; i < 4; i++) {
      const k = api.ease.outCubic(api.prog((t + i * 0.25) % 3.2, 0.2, 0.6));
      ctx.fillStyle = api.rgba(BG[0], 0.82); api.rrect(ctx, -124, -200 + i * 104, 248 * k, 76, 18); ctx.fill();
    }
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(230, -200 + Math.sin(t * 2) * 14, 44, 0, Math.PI * 2); ctx.fill();
  },
  '02': (ctx, api, t) => { // viral shorts: a countdown inside turning rays
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = api.rgba(i % 2 ? A1 : A2, 0.28);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 420, t * 0.4 + i * Math.PI / 6, t * 0.4 + (i + 0.5) * Math.PI / 6); ctx.closePath(); ctx.fill();
    }
    const k = (t % 0.9) / 0.9, n = 3 - (Math.floor(t / 0.9) % 3);
    ctx.strokeStyle = A1; ctx.lineWidth = 22; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, 210, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k)); ctx.stroke();
    api.text(ctx, String(n), 0, 8, { size: 300 * (1 + 0.25 * (1 - api.ease.outCubic(Math.min(1, k * 4)))), family: api.FONTS.impact, color: INK, shrink: false });
  },
  '03': (ctx, api, t) => { // AI and developer workflows: boxes passing packets along a pipeline
    const nodes = [[-260, -180], [40, -180], [260, -20], [-40, 120], [-260, 200]];
    ctx.strokeStyle = api.rgba(INK, 0.35); ctx.lineWidth = 8;
    ctx.beginPath(); nodes.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    nodes.forEach(([x, y], i) => {
      const on = Math.floor(t * 1.6) % nodes.length === i;
      ctx.fillStyle = on ? A1 : api.rgba(INK, 0.14); api.rrect(ctx, x - 86, y - 52, 172, 104, 22); ctx.fill();
      ctx.fillStyle = on ? BG[0] : api.rgba(INK, 0.6); api.rrect(ctx, x - 54, y - 12, 108 - (i % 3) * 22, 14, 7); ctx.fill();
    });
    for (let p = 0; p < 3; p++) {
      const u = ((t * 0.5 + p / 3) % 1) * (nodes.length - 1), i = Math.floor(u), f = u - i;
      ctx.fillStyle = A2; ctx.beginPath(); ctx.arc(api.lerp(nodes[i][0], nodes[i + 1][0], f), api.lerp(nodes[i][1], nodes[i + 1][1], f), 16, 0, Math.PI * 2); ctx.fill();
    }
  },
  '04': (ctx, api, t) => { // investigations: pinned cards, a string between them and a redaction bar
    const cards = [[-220, -150, -0.12], [190, -170, 0.09], [-10, 110, -0.04]];
    cards.forEach(([x, y, r], i) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(r + Math.sin(t + i) * 0.015);
      api.shadow(ctx, 'rgba(0,0,0,0.3)', 24, 0, 12);
      ctx.fillStyle = INK; ctx.fillRect(-130, -100, 260, 200); api.noShadow(ctx);
      ctx.fillStyle = api.rgba(BG[0], 0.85); ctx.fillRect(-112, -82, 224, 120);
      ctx.fillStyle = api.rgba(BG[0], 0.5); ctx.fillRect(-112, 54, 150 - i * 30, 14);
      ctx.fillStyle = BG[0]; ctx.fillRect(-112, 54, 224 * api.prog((t + i * 0.7) % 3, 0.4, 0.5), 14);
      ctx.restore();
    });
    ctx.strokeStyle = A1; ctx.lineWidth = 6;
    ctx.beginPath(); cards.forEach(([x, y], i) => (i ? ctx.lineTo(x, y - 100) : ctx.moveTo(x, y - 100))); ctx.closePath(); ctx.stroke();
    cards.forEach(([x, y]) => { ctx.fillStyle = A1; ctx.beginPath(); ctx.arc(x, y - 100, 14, 0, Math.PI * 2); ctx.fill(); });
  },
  '05': (ctx, api, t) => { // business and maps: a dotted map, two routes and rising bars
    for (let gy = -9; gy <= 9; gy++) for (let gx = -14; gx <= 14; gx++) {
      if (api.noise(gx * 0.33 + 7, gy * 0.42 + 3) < 0.48) continue;
      ctx.fillStyle = api.rgba(INK, 0.3); ctx.beginPath(); ctx.arc(gx * 26, gy * 26 - 30, 6, 0, Math.PI * 2); ctx.fill();
    }
    [[-300, 40, 120, -150, 0], [-80, 120, 320, 10, 0.5]].forEach(([x0, y0, x1, y1, off]) => {
      const u = api.ease.inOutCubic(((t * 0.35 + off) % 1));
      ctx.strokeStyle = A1; ctx.lineWidth = 7; ctx.beginPath();
      for (let s = 0; s <= 30; s++) { const v = (s / 30) * u, x = api.lerp(x0, x1, v), y = api.lerp(y0, y1, v) - Math.sin(v * Math.PI) * 120; if (s) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke();
      ctx.fillStyle = A2; ctx.beginPath(); ctx.arc(api.lerp(x0, x1, u), api.lerp(y0, y1, u) - Math.sin(u * Math.PI) * 120, 15, 0, Math.PI * 2); ctx.fill();
    });
    for (let i = 0; i < 5; i++) { const h = (60 + i * 34) * api.ease.outCubic(api.prog(t % 4, 0.2 + i * 0.12, 0.6)); ctx.fillStyle = i === 4 ? A1 : api.rgba(INK, 0.55); api.rrect(ctx, 150 + i * 44, 250 - h, 30, h, 8); ctx.fill(); }
  },
  '06': (ctx, api, t) => { // how things work: a stack of layers pulling apart, and an orbit
    const gap = 46 + 44 * (0.5 + 0.5 * Math.sin(t * 1.2));
    for (let i = 3; i >= 0; i--) {
      const y = (i - 1.5) * gap;
      ctx.fillStyle = api.mix([A1, INK, A2, INK][i], BG[0], i % 2 ? 0.5 : 0.05);
      ctx.beginPath(); ctx.moveTo(0, y - 86); ctx.lineTo(250, y); ctx.lineTo(0, y + 86); ctx.lineTo(-250, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.moveTo(-250, y); ctx.lineTo(0, y + 86); ctx.lineTo(250, y); ctx.lineTo(250, y + 22); ctx.lineTo(0, y + 108); ctx.lineTo(-250, y + 22); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = api.rgba(INK, 0.4); ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(0, 0, 350, 130, -0.3, 0, Math.PI * 2); ctx.stroke();
    const a = t * 1.4, c = Math.cos(-0.3), s = Math.sin(-0.3), ox = Math.cos(a) * 350, oy = Math.sin(a) * 130;
    ctx.fillStyle = A2; ctx.beginPath(); ctx.arc(ox * c - oy * s, ox * s + oy * c, 20, 0, Math.PI * 2); ctx.fill();
  },
  '07': (ctx, api, t) => { // books and mindset: an open book with a page turning, and three steps
    ctx.fillStyle = api.rgba(INK, 0.2); api.rrect(ctx, -300, -150, 600, 330, 16); ctx.fill();
    ctx.fillStyle = INK; api.rrect(ctx, -284, -166, 284, 330, 10); ctx.fill(); api.rrect(ctx, 0, -166, 284, 330, 10); ctx.fill();
    const turn = Math.cos(((t % 2.4) / 2.4) * Math.PI);
    ctx.fillStyle = api.mix(INK, BG[0], 0.18); ctx.fillRect(turn < 0 ? 284 * turn : 0, -166, 284 * Math.abs(turn), 330);
    ctx.fillStyle = api.rgba(BG[0], 0.45);
    for (let i = 0; i < 5; i++) { ctx.fillRect(-250, -120 + i * 52, 200 - (i % 2) * 50, 16); ctx.fillRect(40, -120 + i * 52, 200 - ((i + 1) % 2) * 60, 16); }
    api.text(ctx, '\u201c', -330, -230, { size: 260, family: api.FONTS.serif, weight: 700, color: A1, shrink: false });
    for (let i = 0; i < 3; i++) { ctx.fillStyle = Math.floor(t * 1.2) % 3 >= i ? A1 : api.rgba(INK, 0.3); ctx.beginPath(); ctx.arc(-80 + i * 80, 240, 18, 0, Math.PI * 2); ctx.fill(); }
  },
  '08': (ctx, api, t) => { // cinematic essays: a letterboxed frame, a light sweep and an aperture
    ctx.fillStyle = api.linear(ctx, -380, 0, 380, 0, [api.mix(BG[1], A1, 0.25), api.mix(BG[1], A2, 0.25)]); ctx.fillRect(-380, -220, 760, 440);
    const x = ((t * 0.25) % 1) * 1100 - 550;
    ctx.fillStyle = api.linear(ctx, x - 160, 0, x + 160, 0, [api.rgba(INK, 0), api.rgba(INK, 0.28), api.rgba(INK, 0)]); ctx.fillRect(-380, -220, 760, 440);
    ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(0, 0, 130, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 6; i++) { const a = t * 0.5 + i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 130, Math.sin(a) * 130); ctx.lineTo(Math.cos(a + 1.9) * 70, Math.sin(a + 1.9) * 70); ctx.stroke(); }
    ctx.fillStyle = '#000000'; ctx.fillRect(-380, -260, 760, 56); ctx.fillRect(-380, 204, 760, 56);
    ctx.fillStyle = api.rgba(INK, 0.7); for (let i = 0; i < 12; i++) { ctx.fillRect(-360 + i * 62, -244, 30, 22); ctx.fillRect(-360 + i * 62, 222, 30, 22); }
  },
};

defineComposition({
  duration: ({ beats }) => (beats.length === DEFAULT.length - 1 ? beats[beats.length - 1].end : DEFAULT[DEFAULT.length - 1]),

  setup(api) {
    const own = api.beats.length === DEFAULT.length - 1;
    return { B: own ? [...api.beats.map((b) => b.start), api.beats[api.beats.length - 1].end] : DEFAULT };
  },

  render(ctx, t, api, state) {
    const { W, H, safe, ease, prog, clamp } = api;
    const { B } = state, last = B.length - 2;
    // The backdrop stays close to the palette's first colour, which the text colour was picked against.
    api.fill(ctx, [BG[0], api.mix(BG[0], BG[1], 0.35)]);
    ctx.fillStyle = api.radial(ctx, safe.cx, safe.y + 700, 0, 800, [api.rgba(A1, 0.22), api.rgba(A1, 0)]);
    ctx.fillRect(0, 0, W, H);

    // Group and title.
    const intro = ease.outCubic(prog(t, 0.05, 0.5));
    ctx.fillStyle = api.rgba(INK, 0.14 * intro);
    api.rrect(ctx, safe.x, safe.y + 10, safe.w, 64, 32); ctx.fill();
    api.text(ctx, STYLE.group, safe.cx, safe.y + 44, { size: 32, weight: 700, color: INK, alpha: intro, maxW: safe.w - 60, maxLines: 1 });
    api.text(ctx, STYLE.title.toUpperCase(), safe.cx, safe.y + 210, { size: 118, family: api.FONTS.impact, color: INK, alpha: clamp(ease.outBack(prog(t, 0.15, 0.5))), maxW: safe.w, maxLines: 2, lineHeight: 1.04 });

    // The group's motif.
    const draw = MOTIF[STYLE.station] || MOTIF['06'];
    const k = clamp(ease.outBack(prog(t, 0.5, 0.6)));
    ctx.save();
    ctx.translate(safe.cx, safe.y + 690);
    ctx.scale(k, k);
    ctx.globalAlpha = clamp(k * 2);
    draw(ctx, api, t);
    ctx.restore();

    // What the style is best for, one point per beat, then its tagline and palette.
    POINTS.forEach((point, i) => {
      const a = api.fade(t, B[i + 1], B[i + 2], 0.3, 0.25);
      if (a <= 0) return;
      const y = safe.y + 1070 + (1 - ease.outCubic(prog(t, B[i + 1], 0.4))) * 50;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = api.rgba(INK, 0.14);
      api.rrect(ctx, safe.x, y, safe.w, 210, 34); ctx.fill();
      ctx.fillStyle = A1;
      ctx.beginPath(); ctx.arc(safe.x + 86, y + 105, 48, 0, Math.PI * 2); ctx.fill();
      api.text(ctx, String(i + 1), safe.x + 86, y + 109, { size: 60, family: api.FONTS.impact, color: on(A1), shrink: false });
      api.text(ctx, point, safe.x + 162, y + 105, { size: 52, weight: 800, color: INK, align: 'left', maxW: safe.w - 200, maxLines: 3, lineHeight: 1.14 });
      ctx.restore();
    });
    const end = api.fade(t, B[last], B[last + 1] + 1, 0.4, 0.1);
    if (end > 0) {
      api.text(ctx, STYLE.tagline, safe.cx, safe.y + 1120, { size: 54, family: api.FONTS.serif, style: 'italic', weight: 600, color: INK, alpha: end, maxW: safe.w - 20, maxLines: 4, lineHeight: 1.2 });
      PAL.forEach((c, i) => {
        const pop = clamp(ease.outBack(prog(t, B[last] + 0.3 + i * 0.08, 0.35)));
        ctx.fillStyle = c; ctx.strokeStyle = api.rgba(INK, 0.5); ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(safe.cx + (i - (PAL.length - 1) / 2) * 96, safe.y + 1276, 34 * pop, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
    }
    api.grain(ctx, t, 0.05);
    api.vignette(ctx, 0.3);
  },
});
