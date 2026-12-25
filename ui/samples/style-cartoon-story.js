// Sample for the Cartoon story style: one character, one prop, a day that passes and a small surprise.

const CAPTIONS = [
  { start: 0.4, end: 3.3, text: 'Mina planted one seed.' },
  { start: 5.3, end: 9.3, text: 'She watched it all day. And all night.' },
  { start: 9.6, end: 12.3, text: 'Nothing. So she went home.' },
  { start: 12.9, end: 16.0, text: 'It came up the moment she stopped staring.' },
];
const GROUND = 1240, SPOT = 610;

// The character. Feet at x,y. o: walk (phase), stride 0..1, arm (radians, or null to swing), bend 0..1,
// look -1..1, blink 0..1, sad 0..1.
function kid(ctx, api, x, y, o) {
  const { walk = 0, stride = 0, arm = null, bend = 0, look = 0, blink = 0, sad = 0 } = o;
  const bob = Math.abs(Math.sin(walk)) * 12 * stride;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(0, 6, 96, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(0, -bob);
  for (const [hx, ph] of [[-12, walk + Math.PI], [12, walk]]) {
    const fx = hx + Math.sin(ph) * 64 * stride, fy = -16 - Math.max(0, Math.cos(ph)) * 34 * stride + bob;
    ctx.strokeStyle = '#3b3a6b'; ctx.lineWidth = 30;
    ctx.beginPath(); ctx.moveTo(hx, -124); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(fx + 14, fy + 4, 32, 17, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.translate(0, -124);
  ctx.rotate(bend * 0.75);
  const limb = (a, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = 26;
    ctx.beginPath(); ctx.moveTo(0, -150); ctx.lineTo(Math.sin(a) * 112, -150 + Math.cos(a) * 112); ctx.stroke();
  };
  limb(-Math.sin(walk) * 0.7 * stride, '#e8b792');
  ctx.fillStyle = '#ff6b6b';
  api.rrect(ctx, -64, -196, 128, 216, 58); ctx.fill();
  // Head, hair, face.
  ctx.fillStyle = '#ffd3b0';
  ctx.beginPath(); ctx.arc(10, -276, 88, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b2140';
  ctx.beginPath(); ctx.arc(10, -290, 90, Math.PI * 0.98, Math.PI * 1.92); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(-74, -300, 40, 0, Math.PI * 2); ctx.fill();
  for (const ex of [26, 66]) {
    ctx.beginPath(); ctx.ellipse(ex + look * 8, -272, 9, 13 * Math.max(0.12, 1 - blink), 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 7;
  ctx.beginPath();
  if (sad > 0.5) ctx.arc(48, -216, 18, Math.PI * 1.15, Math.PI * 1.85); else ctx.arc(48, -244, 18, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,120,120,0.45)';
  ctx.beginPath(); ctx.arc(82, -246, 16, 0, Math.PI * 2); ctx.fill();
  limb(arm === null ? Math.sin(walk) * 0.7 * stride : arm, '#ffd3b0');
  ctx.restore();
}

defineComposition({
  duration: 18.0,

  setup(api) {
    const r = api.rng('cartoon-stars');
    return { stars: Array.from({ length: 60 }, () => [r() * 1080, r() * 900, 2 + r() * 4, r() * 6]) };
  },

  render(ctx, t, api, state) {
    const { W, H, safe, ease, prog, clamp, lerp } = api;
    // One night passes while she waits.
    const day = 1 - ease.inOutCubic(prog(t, 5.4, 1.2)) + ease.inOutCubic(prog(t, 8.0, 1.2));
    const pan = lerp(-40, 40, t / 18);
    api.fill(ctx, [api.mix('#151a4a', '#7cc8ff', day), api.mix('#39307a', '#e6f6ff', day)]);
    for (const [sx, sy, sr, sp] of state.stars) {
      ctx.fillStyle = api.rgba('#ffffff', (1 - day) * (0.5 + 0.5 * Math.sin(t * 3 + sp)));
      ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
    }
    // Sun and moon trade places.
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath(); ctx.arc(820 - pan * 0.2, lerp(1500, 420, day), 90, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4f1de';
    ctx.beginPath(); ctx.arc(260 - pan * 0.2, lerp(400, 1500, day), 70, 0, Math.PI * 2); ctx.fill();
    // Clouds.
    ctx.fillStyle = api.rgba('#ffffff', 0.35 + 0.55 * day);
    for (const [cx, cy, s] of [[200, 520, 1], [760, 660, 0.8], [1250, 440, 1.2]]) {
      const x = ((cx + t * 18 * s) % 1500) - 200;
      api.rrect(ctx, x, cy, 260 * s, 70 * s, 35 * s); ctx.fill();
      api.rrect(ctx, x + 60 * s, cy - 40 * s, 140 * s, 80 * s, 40 * s); ctx.fill();
    }
    // Two rows of hills, the ground and some grass.
    const hill = (y, amp, speed, color) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(-100, H);
      for (let x = -100; x <= W + 100; x += 60) ctx.lineTo(x, y - amp * (0.5 + 0.5 * Math.sin((x + pan * speed) / 170)));
      ctx.lineTo(W + 100, H); ctx.closePath(); ctx.fill();
    };
    hill(1040, 150, 2, api.mix('#252a5e', '#9bd88a', day));
    hill(1140, 90, 4, api.mix('#1c2150', '#6fc46a', day));
    ctx.fillStyle = api.mix('#161a40', '#4caf58', day);
    ctx.fillRect(0, GROUND - 40, W, H);
    ctx.fillStyle = api.mix('#11143a', '#3f9a4c', day);
    for (let i = 0; i < 26; i++) { const gx = ((i * 97 - pan * 6) % 1200) - 60; ctx.beginPath(); ctx.moveTo(gx, GROUND + 30 + (i % 5) * 90); ctx.lineTo(gx + 14, GROUND - 6 + (i % 5) * 90); ctx.lineTo(gx + 28, GROUND + 30 + (i % 5) * 90); ctx.fill(); }

    // The mound, the falling seed, and later the plant.
    ctx.fillStyle = '#7a4f2a';
    ctx.beginPath(); ctx.ellipse(SPOT, GROUND, 70, 22, 0, Math.PI, 0); ctx.fill();
    if (t > 4.1 && t < 4.6) {
      ctx.fillStyle = '#3d2a14';
      ctx.beginPath(); ctx.arc(SPOT, lerp(GROUND - 150, GROUND - 14, ease.inQuad(prog(t, 4.1, 0.4))), 12, 0, Math.PI * 2); ctx.fill();
    }
    const grow = ease.outCubic(prog(t, 12.6, 1.4));
    if (grow > 0) {
      const sway = Math.sin(t * 2) * 10, top = [SPOT + sway, GROUND - 16 - 320 * grow];
      ctx.strokeStyle = '#2f9e44'; ctx.lineWidth = 16; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(SPOT, GROUND - 12); ctx.quadraticCurveTo(SPOT - 30 * grow, GROUND - 170 * grow, top[0], top[1]); ctx.stroke();
      [[13.4, -1, 0.42], [13.7, 1, 0.62]].forEach(([at, side, up]) => {
        const k = clamp(ease.outBack(prog(t, at, 0.5)));
        ctx.save();
        ctx.translate(SPOT - 14 * grow + sway * up, GROUND - 12 - 320 * grow * up);
        ctx.rotate(side * (0.9 - 0.25 * k)); ctx.scale(k, k);
        ctx.fillStyle = '#40c057';
        ctx.beginPath(); ctx.ellipse(0, -52, 26, 56, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });
      const bloom = clamp(ease.outBack(prog(t, 14.2, 0.6)));
      if (bloom > 0) {
        ctx.save();
        ctx.translate(top[0], top[1]); ctx.scale(bloom, bloom); ctx.rotate(Math.sin(t * 2) * 0.08);
        ctx.fillStyle = '#ff8fab';
        for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.ellipse(0, -58, 26, 44, 0, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = '#ffd43b';
        ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        for (let i = 0; i < 6; i++) {
          const a = i * 1.05 + t, d = 120 + 60 * prog(t, 14.3, 1.2), al = 1 - prog(t, 14.3, 1.4);
          ctx.fillStyle = api.rgba('#fff3bf', al);
          ctx.beginPath(); ctx.arc(top[0] + Math.cos(a) * d, top[1] + Math.sin(a) * d, 9, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // Mina: walks in, plants, waits through the night, gives up and leaves.
    const inX = lerp(-160, SPOT - 190, prog(t, 0.2, 3.1)), outX = lerp(0, 900, ease.inQuad(prog(t, 10.0, 2.6)));
    const moving = t < 3.3 || t > 10.0;
    const bend = ease.inOutCubic(prog(t, 3.5, 0.6)) - ease.inOutCubic(prog(t, 4.6, 0.6));
    const x = inX + outX;
    if (x < W + 200) {
      kid(ctx, api, x, GROUND + 6, {
        walk: x / 40, stride: moving ? 1 : 0, bend,
        arm: bend > 0.02 ? 0.9 * bend : t > 5.2 && t < 9.6 ? 0.1 : null,
        look: t > 5.2 && t < 9.6 ? 1 : 0,
        blink: day < 0.5 ? 0.6 : (t % 2.3) < 0.12 ? 1 : 0,
        sad: t > 9.4 ? 1 : 0,
      });
    }

    if (t >= 16.0) {
      const k = clamp(ease.outBack(prog(t, 16.05, 0.5)));
      api.text(ctx, 'GIVE IT TIME', safe.cx, safe.y + 430, { size: 200, family: api.FONTS.impact, color: '#ffffff', stroke: '#2b2140', strokeWidth: 16, alpha: k, maxLines: 1 });
    }
    api.caption(ctx, t, CAPTIONS, { size: 54, color: '#ffffff', hi: '#ffd43b', bg: 'rgba(20,16,40,0.86)', y: safe.y + safe.h - 40 });
  },
});
