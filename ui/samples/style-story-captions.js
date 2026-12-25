// Sample for the Story captions style: "The keeper".
// The narration is the foreground; behind it a slow scene that changes when the story turns.

const DUSK = ['#1b1035', '#5b2a86', '#ff7b54'];
const NIGHT = ['#060a16', '#152b52', '#8fb8de'];

const BEATS = [
  { start: 0.0, end: 3.2, text: 'Every night, he lit the lamp.' },
  { start: 3.2, end: 7.4, text: 'For forty years, no ship ever thanked him.' },
  { start: 7.4, end: 10.4, text: 'He kept it burning anyway.' },
  { start: 10.4, end: 14.4, text: 'He never knew: not one ship was lost.' },
];
const TURN = 7.4;

// Split each beat into chunks of up to four words, each with its own time span.
const CHUNKS = [];
for (const b of BEATS) {
  const words = b.text.split(' ');
  const groups = [];
  for (let i = 0; i < words.length; i += 4) groups.push(words.slice(i, i + 4));
  if (groups.length > 1 && groups[groups.length - 1].length === 1) groups[groups.length - 2].push(groups.pop()[0]);
  const hold = 0.5; // quiet moment at the end of the beat
  const span = (b.end - b.start - hold) / words.length;
  let at = b.start;
  for (const g of groups) {
    CHUNKS.push({ start: at, end: at + span * g.length, last: g === groups[groups.length - 1] ? b.end : at + span * g.length, text: g.join(' ') });
    at += span * g.length;
  }
}

defineComposition({
  duration: 14.4,

  setup(api) {
    const r = api.rng('keeper');
    return {
      blobs: Array.from({ length: 5 }, (_, i) => ({ x: r(), y: 0.15 + r() * 0.7, rad: 0.35 + r() * 0.3, tone: i % 3 })),
      stars: Array.from({ length: 90 }, () => ({ x: r(), y: r() * 0.7, s: 0.6 + r() * 1.8, p: r() * 6.28 })),
    };
  },

  render(ctx, t, api, state) {
    const { W, H, safe, ease, prog, clamp, lerp } = api;
    const night = api.smooth(prog(t, TURN, 1.0));
    const pal = DUSK.map((c, i) => api.mix(c, NIGHT[i], night));

    // Backdrop: deep base, soft drifting light, slow push-in over the whole short.
    api.fill(ctx, pal[0]);
    ctx.save();
    const push = 1 + 0.08 * (t / api.duration);
    ctx.translate(W / 2, H / 2);
    ctx.scale(push, push);
    ctx.translate(-W / 2, -H / 2);
    for (const [i, b] of state.blobs.entries()) {
      const x = (b.x + (api.noise(i, t * 0.05) - 0.5) * 0.4) * W;
      const y = (b.y + (api.noise(i + 9, t * 0.05) - 0.5) * 0.3) * H;
      const rad = b.rad * W * 1.3;
      ctx.fillStyle = api.radial(ctx, x, y, 0, rad, [[0, api.rgba(pal[b.tone === 0 ? 2 : 1], b.tone === 0 ? 0.38 : 0.55)], [1, api.rgba(pal[1], 0)]]);
      ctx.fillRect(0, 0, W, H);
    }
    for (const s of state.stars) {
      const a = night * (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.5 + s.p)));
      ctx.fillStyle = api.rgba('#ffffff', a * 0.8);
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, s.s * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Silhouette: a lighthouse on a headland, its beam sweeping.
    const baseY = H * 0.86, lx = W * 0.24;
    const lampY = baseY - 470;
    const ang = -0.5 + Math.sin(t * 0.7) * 0.55;
    ctx.save();
    ctx.translate(lx, lampY);
    ctx.rotate(ang);
    const beam = ctx.createLinearGradient(0, 0, W * 1.2, 0);
    beam.addColorStop(0, api.rgba('#ffe9b0', 0.5 + 0.2 * night));
    beam.addColorStop(1, api.rgba('#ffe9b0', 0));
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(W * 1.2, -230);
    ctx.lineTo(W * 1.2, 230);
    ctx.lineTo(0, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = api.mix('#120a24', '#03050c', night);
    ctx.beginPath(); // headland
    ctx.moveTo(0, baseY - 40);
    ctx.quadraticCurveTo(W * 0.3, baseY - 150, W * 0.62, baseY + 20);
    ctx.quadraticCurveTo(W * 0.8, baseY + 90, W, baseY + 60);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath(); // tower
    ctx.moveTo(lx - 52, baseY - 80);
    ctx.lineTo(lx - 30, lampY + 30);
    ctx.lineTo(lx + 30, lampY + 30);
    ctx.lineTo(lx + 52, baseY - 80);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(lx - 44, lampY - 34, 88, 64);
    ctx.beginPath();
    ctx.moveTo(lx - 54, lampY - 34);
    ctx.lineTo(lx, lampY - 90);
    ctx.lineTo(lx + 54, lampY - 34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    api.shadow(ctx, '#ffd27a', 60);
    ctx.fillRect(lx - 26, lampY - 22, 52, 40);
    api.noShadow(ctx);
    ctx.restore();

    // The turn: a short white flash.
    const flash = 1 - prog(t, TURN, 0.4);
    if (t >= TURN && flash > 0) { ctx.fillStyle = api.rgba('#ffffff', 0.3 * flash); ctx.fillRect(0, 0, W, H); }

    // Captions: one chunk at a time, the spoken word brightest.
    for (const c of CHUNKS) {
      if (t < c.start || t >= c.last) continue;
      const a = api.fade(t, c.start, c.last, 0.14, 0.14);
      const rise = (1 - ease.outCubic(prog(t, c.start, 0.3))) * 30;
      const n = c.text.split(' ').length;
      const at = clamp((t - c.start) / (c.end - c.start)) * n;
      ctx.save();
      api.shadow(ctx, 'rgba(0,0,0,0.6)', 30, 0, 8);
      api.words(ctx, c.text, safe.cx, safe.cy - 40 + rise, { size: 116, family: api.FONTS.serif, weight: 700, color: '#fff8ec', maxW: safe.w - 30, maxLines: 3, lineHeight: 1.14 },
        (i) => {
          const spoken = i < Math.floor(at), now = i === Math.floor(at) && t < c.end;
          return { a: a * (now ? 1 : spoken || t >= c.end ? 0.72 : 0.25), s: now ? 1.06 : 1 };
        });
      ctx.restore();
    }

    api.vignette(ctx, lerp(0.45, 0.6, night));
    api.grain(ctx, t, 0.07);
  },
});
