// Sample for the Satisfying loop style: balls in a ring. Every time the white one lands, another joins.

const CX = 497, CY = 880, R = 400, BALL = 24, G = 1500, HZ = 120, MAX = 24;
const HUES = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#38d9a9', '#4dabf7', '#748ffc', '#da77f2'];

defineComposition({
  duration: 16.0,

  // The whole run is worked out once, in fixed steps, so a frame looks the same every time it is drawn.
  setup() {
    const frames = 16 * HZ + 1;
    const make = (x, y, vx, vy, born) => ({ x, y, vx, vy, born, path: new Float32Array(frames * 2) });
    const balls = [make(CX - 150, CY - 120, 330, -80, 0)];
    const hits = [];
    for (let f = 0; f < frames; f++) {
      const count = balls.length;
      for (let i = 0; i < count; i++) {
        const b = balls[i];
        if (f > b.born) {
          b.vy += G / HZ; b.x += b.vx / HZ; b.y += b.vy / HZ;
          const dx = b.x - CX, dy = b.y - CY, d = Math.hypot(dx, dy);
          if (d > R - BALL) {
            const nx = dx / d, ny = dy / d, dot = b.vx * nx + b.vy * ny;
            if (dot > 0) {
              b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny;
              if (dot > 140) hits.push([f, b.x, b.y, i]);
              if (i === 0 && dot > 140 && balls.length < MAX && f > HZ * 1.2 && f < HZ * 13.6) {
                const a = balls.length * 2.4;
                balls.push(make(CX, CY - 60, Math.cos(a) * 300, Math.sin(a) * 300 - 120, f));
              }
            }
            b.x = CX + nx * (R - BALL); b.y = CY + ny * (R - BALL);
          }
        }
        b.path[f * 2] = b.x; b.path[f * 2 + 1] = b.y;
      }
    }
    return { balls, hits, frames };
  },

  render(ctx, t, api, state) {
    const { W, H, safe, ease, prog, clamp } = api;
    const f = Math.min(state.frames - 1, Math.floor(t * HZ));
    api.fill(ctx, ['#0d0b1e', '#191335']);
    ctx.fillStyle = api.radial(ctx, CX, CY, 0, 760, ['rgba(116,143,252,0.16)', 'rgba(116,143,252,0)']);
    ctx.fillRect(0, 0, W, H);

    // The ring lights up where it is hit.
    let flash = 0;
    for (const [hf, hx, hy, who] of state.hits) {
      const age = (f - hf) / HZ;
      if (age < 0 || age > 0.45) continue;
      const k = age / 0.45, color = who === 0 ? '#ffffff' : HUES[(who - 1) % HUES.length];
      flash = Math.max(flash, 1 - k);
      ctx.strokeStyle = api.rgba(color, 0.7 * (1 - k)); ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(hx, hy, BALL + 70 * ease.outCubic(k), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = api.mix('#4a4380', '#ffffff', flash * 0.7); ctx.lineWidth = 14;
    ctx.beginPath(); ctx.arc(CX, CY, R + 7, 0, Math.PI * 2); ctx.stroke();

    // Balls and their trails.
    let alive = 0;
    state.balls.forEach((b, i) => {
      if (f < b.born) return;
      alive++;
      const color = i === 0 ? '#ffffff' : HUES[(i - 1) % HUES.length];
      for (let k = 12; k >= 1; k--) {
        const ff = f - k * 3;
        if (ff < b.born) continue;
        ctx.fillStyle = api.rgba(color, 0.32 * (1 - k / 13));
        ctx.beginPath(); ctx.arc(b.path[ff * 2], b.path[ff * 2 + 1], BALL * (1 - k / 16), 0, Math.PI * 2); ctx.fill();
      }
      const pop = clamp(ease.outBack(clamp((f - b.born) / (HZ * 0.3))));
      api.shadow(ctx, color, 26);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(b.path[f * 2], b.path[f * 2 + 1], BALL * (i === 0 ? 1.15 : pop), 0, Math.PI * 2); ctx.fill();
      api.noShadow(ctx);
    });

    // What is going on, and the count.
    const closing = t >= 14.2;
    api.text(ctx, closing ? 'How many did you count?' : 'Every time the white ball lands, a new one joins.', safe.cx, safe.y + 110, { size: 62, weight: 800, color: '#ffffff', alpha: api.fade(t, closing ? 14.2 : 0.2, closing ? 16.1 : 14.0, 0.4, 0.2), maxW: safe.w - 40, maxLines: 2, lineHeight: 1.16 });
    api.text(ctx, String(alive), safe.cx - 130, CY + R + 150, { size: 190, family: api.FONTS.impact, color: '#ffffff', align: 'right', shrink: false });
    api.text(ctx, alive === 1 ? 'BALL' : 'BALLS', safe.cx - 100, CY + R + 156, { size: 96, family: api.FONTS.impact, color: api.rgba('#ffffff', 0.6), align: 'left', shrink: false });
    api.vignette(ctx, 0.35);
  },
});
