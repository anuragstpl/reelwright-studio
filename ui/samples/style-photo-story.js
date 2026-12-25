// Sample for the Photo story style: "One hill, three lights".
// It uses three pictures from the project (hill-dawn.jpg, hill-noon.jpg, hill-night.jpg).
// If a picture is missing, a numbered panel stands in so the timing can still be reviewed.

const BEATS = [
  { start: 0.0, end: 4.2, image: 'hill-dawn.jpg', mode: 'full', tag: '06:10', title: 'Same hill.', line: 'The first light is the softest of the day.', move: 'in' },
  { start: 4.2, end: 8.4, image: 'hill-noon.jpg', mode: 'card', tag: '13:00', title: 'Same house.', line: 'By noon every colour is turned all the way up.', move: 'left' },
  { start: 8.4, end: 12.8, image: 'hill-night.jpg', mode: 'full', tag: '21:40', title: 'A different world.', line: 'After dark, one small window does all the work.', move: 'out' },
];

defineComposition({
  duration: 12.8,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, fade, lerp } = api;
    api.fill(ctx, '#0c0e14');

    BEATS.forEach((b, i) => {
      // Each picture overlaps the next by a 0.35 s cross-fade.
      const a = i === 0 ? fade(t, b.start - 1, b.end + 0.35, 0.01, 0.35) : fade(t, b.start, b.end + 0.35, 0.35, i === BEATS.length - 1 ? 0.01 : 0.35);
      if (a <= 0) return;
      const pic = api.img(b.image);
      // Linear in time, so the picture never seems to stop.
      const k = prog(t, b.start, b.end - b.start + 0.35);
      const zoom = b.move === 'in' ? 1 + 0.12 * k : b.move === 'out' ? 1.12 - 0.12 * k : 1.08;
      const px = b.move === 'left' ? lerp(0.62, 0.38, k) : 0.5;
      ctx.save();
      ctx.globalAlpha = a;
      if (b.mode === 'full') {
        if (!api.cover(ctx, pic, 0, 0, W, H, { zoom, px, py: 0.62 })) placeholder(0, 0, W, H, i);
      } else {
        // Card mode: a blurred, darkened copy fills the frame; the picture sits on top.
        ctx.filter = 'blur(40px) brightness(0.5)';
        if (!api.cover(ctx, pic, -60, -60, W + 120, H + 120, { zoom: 1.2 })) { ctx.filter = 'none'; api.fill(ctx, '#151a26'); }
        ctx.filter = 'none';
        const cw = safe.w * 0.92, ch = cw * 1.06;
        const settle = ease.outCubic(prog(t, b.start, 0.6));
        ctx.translate(safe.cx, safe.y + 130 + ch / 2);
        ctx.rotate(lerp(0.05, 0.012, settle));
        api.shadow(ctx, 'rgba(0,0,0,0.5)', 60, 0, 30);
        ctx.fillStyle = '#ffffff'; api.rrect(ctx, -cw / 2 - 12, -ch / 2 - 12, cw + 24, ch + 24, 44); ctx.fill();
        api.noShadow(ctx);
        if (!api.cover(ctx, pic, -cw / 2, -ch / 2, cw, ch, { zoom, px, py: 0.7, r: 36 })) placeholder(-cw / 2, -ch / 2, cw, ch, i);
      }
      ctx.restore();
    });

    // Darken the lower part so the words always read.
    ctx.fillStyle = api.linear(ctx, 0, H * 0.5, 0, H, [[0, 'rgba(0,0,0,0)'], [0.55, 'rgba(0,0,0,0.6)'], [1, 'rgba(0,0,0,0.85)']]);
    ctx.fillRect(0, H * 0.5, W, H * 0.5);

    for (const b of BEATS) {
      const a = fade(t, b.start + 0.25, b.end, 0.3, 0.25);
      if (a <= 0) continue;
      // Time-of-day tag in a pill, top-left.
      const k = ease.outCubic(prog(t, b.start + 0.25, 0.4));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(safe.x - (1 - k) * 60, safe.y + 20);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; api.rrect(ctx, 0, 0, 190, 72, 36); ctx.fill();
      api.text(ctx, b.tag, 95, 38, { size: 40, family: api.FONTS.mono, weight: 600, color: '#ffffff', shrink: false });
      ctx.restore();
      // Title and line, bottom-left of the safe area.
      ctx.save();
      api.shadow(ctx, 'rgba(0,0,0,0.7)', 24, 0, 6);
      const base = H - safe.bottom - 40;
      const line = api.text(ctx, b.line, safe.x, base, { size: 52, weight: 500, color: api.rgba('#ffffff', 0.9), align: 'left', valign: 'bottom', maxW: safe.w, maxLines: 3, lineHeight: 1.25, alpha: a * prog(t, b.start + 0.8, 0.4) });
      api.words(ctx, b.title, safe.x, base - line.height - 26, { size: 112, weight: 800, color: '#ffffff', align: 'left', valign: 'bottom', maxW: safe.w, maxLines: 2 },
        (n) => { const w = ease.outCubic(api.stagger(n, t, b.start + 0.3, 0.09, 0.35)); return { a: a * w, dy: (1 - w) * 40 }; });
      ctx.restore();
    }
    api.vignette(ctx, 0.25);

    function placeholder(x, y, w, h, i) {
      ctx.fillStyle = ['#2a3350', '#25433f', '#3b2a4a'][i % 3];
      api.rrect(ctx, x, y, w, h, 36); ctx.fill();
      api.text(ctx, `picture ${i + 1}`, x + w / 2, y + h / 2, { size: 72, family: api.FONTS.mono, weight: 600, color: 'rgba(255,255,255,0.5)', shrink: false });
    }
  },
});
