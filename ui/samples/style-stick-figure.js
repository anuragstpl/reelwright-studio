// Sample for the Stick figure style: a runner, a door that says PULL, and a lot of pushing.

const INK = '#1c1c1c', PAPER = '#fbfaf5', RED = '#e03131';
const GROUND = 1180, WALL = 668;

// Poses are joint angles in radians, measured from straight down; positive swings toward +x.
const POSE = {
  stand: { lean: 0, hipL: 0.08, kneeL: 0, hipR: -0.08, kneeR: 0, shL: 0.15, elL: 0.1, shR: -0.15, elR: 0.1 },
  push: { lean: 0.55, hipL: -0.75, kneeL: 0.1, hipR: 0.35, kneeR: 0.9, shL: 1.35, elL: 0.1, shR: 1.5, elR: 0.1 },
  slump: { lean: 0.3, hipL: 0.1, kneeL: 0.25, hipR: -0.1, kneeR: 0.25, shL: 0.05, elL: 0, shR: -0.05, elR: 0 },
  think: { lean: -0.04, hipL: 0.08, kneeL: 0, hipR: -0.08, kneeR: 0, shL: 2.3, elL: 1.5, shR: -0.15, elR: 0.1 },
  pull: { lean: -0.3, hipL: 0.45, kneeL: 0.2, hipR: -0.3, kneeR: 0.1, shL: 1.25, elL: 0.3, shR: -0.4, elR: 0.4 },
};
const cycle = (ph, lean, swing, knee, arms, elbow) => ({
  lean,
  hipL: Math.sin(ph) * swing, kneeL: 0.15 + knee * Math.max(0, Math.cos(ph)),
  hipR: -Math.sin(ph) * swing, kneeR: 0.15 + knee * Math.max(0, -Math.cos(ph)),
  shL: -Math.sin(ph) * arms, elL: elbow, shR: Math.sin(ph) * arms, elR: elbow,
});
const blend = (a, b, k) => Object.fromEntries(Object.keys(a).map((key) => [key, a[key] + (b[key] - a[key]) * k]));

// Draws the figure with its lower foot on the ground at x, and returns where the head is.
function stick(ctx, x, p, lift = 0) {
  const seg = (o, a, len) => [o[0] + Math.sin(a) * len, o[1] + Math.cos(a) * len];
  const reach = (hip, knee) => Math.cos(hip) * 82 + Math.cos(hip - knee) * 82;
  const hip = [x, GROUND - Math.max(reach(p.hipL, p.kneeL), reach(p.hipR, p.kneeR)) - lift];
  const neck = [hip[0] + Math.sin(p.lean) * 132, hip[1] - Math.cos(p.lean) * 132];
  const head = [neck[0] + Math.sin(p.lean) * 46, neck[1] - Math.cos(p.lean) * 46];
  const limb = (o, a1, a2, len) => { const m = seg(o, a1, len), e = seg(m, a2, len); ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(m[0], m[1]); ctx.lineTo(e[0], e[1]); ctx.stroke(); };
  ctx.strokeStyle = INK; ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  limb(hip, p.hipR, p.hipR - p.kneeR, 82);
  limb(neck, p.shR, p.shR + p.elR, 64);
  ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(neck[0], neck[1]); ctx.stroke();
  limb(hip, p.hipL, p.hipL - p.kneeL, 82);
  limb(neck, p.shL, p.shL + p.elL, 64);
  ctx.fillStyle = PAPER;
  ctx.beginPath(); ctx.arc(head[0], head[1], 40, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  return head;
}

defineComposition({
  duration: 17.0,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, clamp, lerp } = api;
    api.fill(ctx, PAPER);
    ctx.strokeStyle = 'rgba(40,60,120,0.07)'; ctx.lineWidth = 3;
    for (let y = 120; y < H; y += 90) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    // The building, its door seen edge-on, and the sign.
    const open = ease.outCubic(prog(t, 10.9, 0.9));
    const shake = t > 3.7 && t < 7.3 ? Math.sin(t * 50) * 3 : 0;
    ctx.fillStyle = '#efece2'; ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.lineJoin = 'round';
    ctx.fillRect(WALL, 300, W, GROUND - 300); ctx.strokeRect(WALL, 300, W, GROUND - 300);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(28,28,28,0.25)';
    for (let r = 0; r < 12; r++) for (let c = 0; c < 4; c++) ctx.strokeRect(WALL + 30 + c * 130 + (r % 2) * 60, 330 + r * 70, 110, 50);
    ctx.fillStyle = '#4dabf7'; ctx.strokeStyle = INK; ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(WALL - 6 + shake, GROUND - 400); ctx.lineTo(WALL - 6 + shake, GROUND);
    ctx.lineTo(WALL - 22 - 170 * open + shake, GROUND + 26 * open); ctx.lineTo(WALL - 22 - 170 * open + shake, GROUND - 400 + 26 * open);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    const wig = t > 9.4 && t < 10.6 ? Math.sin(t * 22) * 0.1 : 0;
    ctx.save();
    ctx.translate(WALL, GROUND - 520); ctx.rotate(wig);
    ctx.fillStyle = t > 9.4 ? '#ffd43b' : '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = 10;
    ctx.fillRect(-250, -60, 250, 110); ctx.strokeRect(-250, -60, 250, 110);
    api.text(ctx, 'PULL', -125, -2, { size: 84, family: api.FONTS.impact, color: INK, letterSpacing: 6, shrink: false });
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-20, GROUND + 4); ctx.lineTo(W + 20, GROUND + 4); ctx.stroke();

    // The runner. Each stage blends from the pose before it.
    const runX = lerp(-90, 498, ease.outQuad(prog(t, 0.8, 2.6)));
    let x = runX, pose = cycle(runX / 42, 0.24, 0.95, 1.2, 0.9, 1.2);
    pose = blend(pose, POSE.stand, ease.outCubic(prog(t, 3.2, 0.3)));
    if (t > 3.6) {
      const slip = Math.sin(t * 9);
      const strain = { ...POSE.push, hipL: POSE.push.hipL + slip * 0.18, hipR: POSE.push.hipR - slip * 0.18, kneeR: POSE.push.kneeR + slip * 0.2 };
      pose = blend(pose, strain, ease.outCubic(prog(t, 3.6, 0.35)));
      x += 28 * prog(t, 3.6, 0.35) - 26 * prog(t, 4.2, 3.0);
    }
    if (t > 7.4) pose = blend(pose, { ...POSE.slump, lean: POSE.slump.lean + Math.sin(t * 7) * 0.04 }, ease.inOutCubic(prog(t, 7.4, 0.5)));
    if (t > 9.0) pose = blend(pose, POSE.think, ease.inOutCubic(prog(t, 9.0, 0.4)));
    if (t > 10.6) { pose = blend(pose, POSE.pull, ease.inOutCubic(prog(t, 10.6, 0.4))); x += 34 * prog(t, 10.6, 0.3) - 110 * open; }
    if (t > 12.2) {
      const go = prog(t, 12.2, 2.0);
      x += 720 * go;
      pose = blend(pose, cycle(go * 22, 0.06, 0.5, 0.6, 0.45, 0.2), prog(t, 12.2, 0.3));
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, t > 12.2 ? WALL - 8 : W, H); ctx.clip();
    const head = stick(ctx, x, pose);
    ctx.restore();

    // Effort marks, the question and the idea.
    if (t > 3.9 && t < 7.3) {
      ctx.strokeStyle = INK; ctx.lineWidth = 8;
      for (let i = 0; i < 3; i++) {
        const a = -2.2 - i * 0.45, d = 62 + ((t * 90 + i * 20) % 40);
        ctx.beginPath(); ctx.moveTo(head[0] + Math.cos(a) * d, head[1] + Math.sin(a) * d); ctx.lineTo(head[0] + Math.cos(a) * (d + 26), head[1] + Math.sin(a) * (d + 26)); ctx.stroke();
      }
      api.text(ctx, 'push', head[0] - 210, head[1] - 40 - 14 * Math.sin(t * 9), { size: 92, family: api.FONTS.hand, weight: 700, color: RED, shrink: false });
    }
    const mark = t >= 9.0 && t < 9.6 ? '?' : t >= 9.6 && t < 10.7 ? '!' : '';
    if (mark) {
      const k = clamp(ease.outBack(prog(t, mark === '?' ? 9.0 : 9.6, 0.3)));
      api.text(ctx, mark, head[0] - 96, head[1] - 76, { size: 130 * k, family: api.FONTS.impact, color: RED, shrink: false });
    }

    // Title and the moral.
    if (t < 1.4) api.text(ctx, 'The door', safe.cx - 150, safe.y + 220, { size: 150, family: api.FONTS.hand, weight: 700, color: INK, alpha: api.fade(t, 0.1, 1.4, 0.3, 0.3), shrink: false });
    if (t >= 14.2) {
      const k = ease.outCubic(prog(t, 14.2, 0.5));
      api.text(ctx, 'Read the sign.', safe.x + 20, safe.y + 1250, { size: 150, family: api.FONTS.hand, weight: 700, color: INK, align: 'left', alpha: k, maxW: safe.w, maxLines: 1 });
      ctx.strokeStyle = RED; ctx.lineWidth = 12;
      ctx.beginPath(); ctx.moveTo(safe.x + 24, safe.y + 1330); ctx.quadraticCurveTo(safe.x + 300, safe.y + 1350, safe.x + 24 + 640 * prog(t, 14.6, 0.5), safe.y + 1326); ctx.stroke();
    }
  },
});
