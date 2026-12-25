// Sample composition: "Why does a minute have 60 seconds?"
// Written by hand against skills/studio-runtime/SKILL.md, in the Explainer style.
// It is used for the demo project and by the automated checks.

const C = { night: '#10161d', deep: '#0b1016', cream: '#f4ead8', amber: '#ffb627', teal: '#3bc9b5', coral: '#ff6b57', clay: '#c98a5a', clayDark: '#8d5a36' };

const BEATS = [
  { start: 0.0, end: 2.6, title: 'WHY 60?', voice: 'Why does a minute have sixty seconds?' },
  { start: 2.6, end: 6.6, title: 'BABYLON COUNTED IN SIXTIES', voice: 'Four thousand years ago, Babylon counted in sixties, not tens.' },
  { start: 6.6, end: 10.8, title: 'SIXTY SPLITS TWELVE WAYS', voice: 'Sixty divides cleanly by twelve different numbers. Ten only manages four.' },
  { start: 10.8, end: 15.0, title: 'THE FIRST SMALL PART', voice: 'Astronomers cut the hour into sixty small parts, then cut each of those again.' },
  { start: 15.0, end: 17.6, title: 'MINUTE. SECOND.', voice: 'First small part: the minute. Second small part: the second.' },
];
const DIVISORS = [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30, 60];
const SLICES = [2, 3, 4, 5, 6, 10, 12];

defineComposition({
  duration: 17.6,
  fps: 30,

  setup(api) {
    const r = api.rng('sixty');
    return {
      stars: Array.from({ length: 70 }, () => ({ x: r(), y: r(), s: 0.4 + r() * 1.6, p: r() * 6.28 })),
      // Wedge marks on the tablet: 6 rows of 10, each with a slight hand-made tilt.
      wedges: Array.from({ length: 60 }, (_, i) => ({ col: i % 10, row: Math.floor(i / 10), tilt: (r() - 0.5) * 0.5, dy: (r() - 0.5) * 8 })),
    };
  },

  render(ctx, t, api, state) {
    const { W, H, safe, ease, prog, fade, lerp, clamp } = api;
    const F = api.FONTS;

    // ---- backdrop: night sky that warms a little as the story goes on
    const warm = api.smooth(prog(t, 2.2, 3));
    api.fill(ctx, [api.mix(C.deep, '#1a1410', warm * 0.6), api.mix(C.night, '#2a1c12', warm * 0.7)]);
    for (const s of state.stars) {
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.3 + s.p));
      ctx.fillStyle = api.rgba(C.cream, 0.5 * tw * (1 - warm * 0.5));
      ctx.beginPath();
      ctx.arc(s.x * W, ((s.y + t * 0.004 * s.s) % 1) * H, s.s * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // The diagram zone sits between the beat title and the captions.
    const cx = safe.cx, cy = 940;

    // ---- beat 1: a clock face draws itself, the question lands
    {
      const b = BEATS[0];
      const a = fade(t, b.start, b.end, 0.01, 0.3);
      if (a > 0) {
        ctx.save();
        ctx.globalAlpha = a;
        const R = 330;
        for (let i = 0; i < 60; i++) {
          const k = ease.outCubic(api.stagger(i, t, 0.05, 0.012, 0.3));
          if (k <= 0) continue;
          const ang = (i / 60) * Math.PI * 2 - Math.PI / 2;
          const big = i % 5 === 0;
          const r0 = R - (big ? 46 : 22) * k;
          ctx.strokeStyle = big ? C.amber : api.rgba(C.cream, 0.7);
          ctx.lineWidth = big ? 9 : 4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R);
          ctx.lineTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
          ctx.stroke();
        }
        // The second hand ticks once a frame-second, with a little overshoot.
        const ticks = Math.floor(t * 4);
        const settle = api.spring(clamp((t * 4) % 1 * 1.6), 0.7);
        const hand = ((ticks + settle) / 60) * Math.PI * 2 - Math.PI / 2;
        ctx.strokeStyle = C.coral;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(hand) * 46, cy - Math.sin(hand) * 46);
        ctx.lineTo(cx + Math.cos(hand) * (R - 70), cy + Math.sin(hand) * (R - 70));
        ctx.stroke();
        ctx.fillStyle = C.coral;
        ctx.beginPath();
        ctx.arc(cx, cy, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        api.words(ctx, b.title, cx, safe.y + 170, { size: 300, family: F.impact, color: C.cream, maxW: safe.w, maxLines: 1 },
          (i) => {
            const k = ease.outBack(api.stagger(i, t, 0.25, 0.16, 0.45));
            return { a: a * clamp(k * 2), s: 0.6 + 0.4 * k, dy: (1 - k) * 90, color: i === 1 ? C.amber : C.cream };
          });
      }
    }

    // ---- beat 2: a clay tablet rises and fills with sixty wedge marks
    {
      const b = BEATS[1];
      const a = fade(t, b.start, b.end, 0.25, 0.3);
      if (a > 0) {
        const rise = ease.outBack(prog(t, b.start, 0.6));
        const tw = 600, th = 500;
        const tx = cx - tw / 2, ty = cy - 60 - th / 2 + (1 - rise) * 500 + Math.sin(t * 1.8) * 5;
        ctx.save();
        ctx.globalAlpha = a;
        api.shadow(ctx, 'rgba(0,0,0,0.45)', 50, 0, 26);
        ctx.fillStyle = C.clay;
        api.rrect(ctx, tx, ty, tw, th, 46);
        ctx.fill();
        api.noShadow(ctx);
        ctx.strokeStyle = C.clayDark;
        ctx.lineWidth = 8;
        api.rrect(ctx, tx, ty, tw, th, 46);
        ctx.stroke();
        let shown = 0;
        for (let i = 0; i < 60; i++) {
          const k = ease.outCubic(api.stagger(i, t, b.start + 0.7, 0.036, 0.16));
          if (k <= 0) continue;
          shown++;
          const w = state.wedges[i];
          const x = tx + 66 + w.col * 52, y = ty + 84 + w.row * 68 + w.dy;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(w.tilt);
          ctx.scale(k, k);
          ctx.fillStyle = C.clayDark;
          ctx.beginPath();
          ctx.moveTo(-15, -22);
          ctx.lineTo(15, -22);
          ctx.lineTo(0, 24);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        api.text(ctx, String(shown), cx - 14, ty + th + 84, { size: 108, family: F.mono, weight: 800, color: C.amber, align: 'right', shrink: false });
        api.text(ctx, 'marks', cx + 10, ty + th + 92, { size: 60, family: F.round, weight: 600, color: api.rgba(C.cream, 0.8), align: 'left', shrink: false });
        ctx.restore();
        title(b, a);
      }
    }

    // ---- beat 3: one circle, sliced evenly in more and more ways
    {
      const b = BEATS[2];
      const a = fade(t, b.start, b.end, 0.25, 0.3);
      if (a > 0) {
        const local = t - b.start - 0.4;
        const step = clamp(Math.floor(local / 0.48), 0, SLICES.length - 1);
        const n = SLICES[step];
        const into = ease.outCubic(clamp((local - step * 0.48) / 0.3));
        const R = 215 * ease.outBack(prog(t, b.start, 0.5));
        const pieY = cy - 105;
        ctx.save();
        ctx.globalAlpha = a;
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * Math.PI * 2 - Math.PI / 2, a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
          const mid = (a0 + a1) / 2, gap = 14 * into;
          ctx.fillStyle = i % 2 ? C.teal : C.amber;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(mid) * gap, pieY + Math.sin(mid) * gap);
          ctx.arc(cx + Math.cos(mid) * gap, pieY + Math.sin(mid) * gap, Math.max(0, R), a0, a1);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        api.text(ctx, `60 ÷ ${n} = ${60 / n}`, cx, pieY + 290, { size: 76, family: F.mono, weight: 700, color: C.cream, alpha: a, shrink: false });
        // The twelve divisors light up as they are reached.
        const chipW = 62, gapX = 8, perRow = 12;
        DIVISORS.forEach((d, i) => {
          const k = ease.outBack(api.stagger(i, t, b.start + 0.5, 0.2, 0.3));
          if (k <= 0) return;
          const x = cx - (perRow * chipW + (perRow - 1) * gapX) / 2 + (i % perRow) * (chipW + gapX);
          const y = pieY + 356;
          ctx.save();
          ctx.globalAlpha = a * clamp(k);
          ctx.translate(x + chipW / 2, y + 32);
          ctx.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
          ctx.fillStyle = api.rgba(C.cream, 0.12);
          api.rrect(ctx, -chipW / 2, -32, chipW, 64, 14);
          ctx.fill();
          api.text(ctx, String(d), 0, 2, { size: 34, family: F.mono, weight: 700, color: C.cream, shrink: false });
          ctx.restore();
        });
        title(b, a);
      }
    }

    // ---- beats 4 and 5: the hour is cut into 60, then one part is cut into 60 again
    {
      const b = BEATS[3], e = BEATS[4];
      const a = fade(t, b.start, e.end, 0.25, 0.01);
      if (a > 0) {
        const barW = safe.w - 60, x0 = safe.x + 30;
        const cut1 = ease.inOutCubic(prog(t, b.start + 0.5, 1.1));
        const zoom = ease.inOutCubic(prog(t, b.start + 2.0, 0.9));
        const cut2 = ease.inOutCubic(prog(t, b.start + 2.9, 1.0));
        const y1 = cy - 190, y2 = cy + 70, hgt = 110;
        ctx.save();
        ctx.globalAlpha = a;

        // Row 1: one hour.
        bar(x0, y1, barW, hgt, C.amber, 60, cut1);
        api.text(ctx, '1 hour', x0, y1 - 50, { size: 54, family: F.round, weight: 600, color: C.cream, align: 'left', shrink: false });
        api.text(ctx, cut1 > 0.05 ? `${Math.round(60 * cut1)} parts` : '', x0 + barW, y1 - 50, { size: 54, family: F.mono, weight: 700, color: C.amber, align: 'right', shrink: false });

        // One part drops down and widens into row 2.
        if (zoom > 0) {
          const partW = barW / 60;
          const sx = x0 + partW * 22;
          ctx.strokeStyle = api.rgba(C.cream, 0.5 * zoom);
          ctx.lineWidth = 3;
          ctx.setLineDash([10, 10]);
          ctx.beginPath();
          ctx.moveTo(sx, y1 + hgt);
          ctx.lineTo(lerp(sx, x0, zoom), y2);
          ctx.moveTo(sx + partW, y1 + hgt);
          ctx.lineTo(lerp(sx + partW, x0 + barW, zoom), y2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = C.coral;
          ctx.fillRect(sx, y1, partW, hgt);
          const w2 = lerp(partW, barW, zoom);
          bar(lerp(sx, x0, zoom), y2, w2, hgt, C.teal, 60, cut2);
          api.text(ctx, '1 minute', x0, y2 + hgt + 56, { size: 54, family: F.round, weight: 600, color: C.cream, align: 'left', alpha: zoom, shrink: false });
          api.text(ctx, cut2 > 0.05 ? `${Math.round(60 * cut2)} parts` : '', x0 + barW, y2 + hgt + 56, { size: 54, family: F.mono, weight: 700, color: C.teal, align: 'right', shrink: false });
        }

        // Labels for the last beat: the Latin names the words come from.
        const lab = ease.outCubic(prog(t, e.start, 0.5));
        plate('pars minuta prima', y1 + hgt / 2, lab);
        plate('pars minuta secunda', y2 + hgt / 2, ease.outCubic(prog(t, e.start + 0.5, 0.5)));
        ctx.restore();
        title(t < e.start ? b : e, t < e.start ? fade(t, b.start, e.start, 0.25, 0.2) : fade(t, e.start, e.end + 1, 0.2, 0.01));
      }
    }

    api.caption(ctx, t, BEATS.map((b) => ({ start: b.start, end: b.end, text: b.voice })), { size: 54, bg: api.rgba(C.deep, 0.82), hi: C.amber, color: C.cream });
    api.vignette(ctx, 0.35);
    api.grain(ctx, t, 0.05);

    // A bar divided into `parts` segments; `k` (0..1) is how far the cuts have opened.
    function bar(x, y, w, h, color, parts, k) {
      const gap = Math.min(3, (w / parts) * 0.3) * k;
      const pw = w / parts;
      ctx.fillStyle = color;
      if (k <= 0) {
        api.rrect(ctx, x, y, w, h, 16);
        ctx.fill();
        return;
      }
      for (let i = 0; i < parts; i++) ctx.fillRect(x + i * pw + gap / 2, y, Math.max(0.5, pw - gap), h);
    }

    // A cream plate with a Latin name, laid over a bar.
    function plate(label, y, k) {
      if (k <= 0) return;
      ctx.save();
      ctx.globalAlpha *= k;
      api.font(ctx, 56, F.serif, 600, 'italic');
      const w = ctx.measureText(label).width + 64;
      ctx.fillStyle = C.cream;
      api.rrect(ctx, cx - w / 2, y - 44, w, 88, 44);
      ctx.fill();
      api.text(ctx, label, cx, y + 2, { size: 56, family: F.serif, weight: 600, style: 'italic', color: C.deep, shrink: false });
      ctx.restore();
    }

    // Beat title at the top of the safe area, words rising one by one.
    function title(b, alpha) {
      api.words(ctx, b.title, safe.x + 6, safe.y + 40, { size: 108, family: F.sans, weight: 900, color: C.cream, align: 'left', valign: 'top', maxW: safe.w - 12, maxLines: 3, lineHeight: 1.0 },
        (i) => {
          const k = ease.outCubic(api.stagger(i, t, b.start + 0.1, 0.07, 0.35));
          return { a: alpha * k, dy: (1 - k) * 46 };
        });
    }
  },
});
