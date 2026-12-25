// Sample for the Product promo style: an invented app, "Sunlist".
// A phone frame carries the product. If the short has pictures named screen-1.png,
// screen-2.png ... they are shown inside the phone; otherwise a drawn screen stands in.

const INK = '#2b1a07', SUN = '#ffb703', DEEP = '#fb8500', CREAM = '#fff8e8';
const TASKS = [
  { text: 'Send the invoice', doneAt: 6.2 },
  { text: 'Call the dentist', doneAt: 7.4 },
  { text: 'Walk before dinner', doneAt: 8.6 },
];
const POINTS = [
  { at: 3.4, end: 5.8, title: 'Pick three', line: 'Only three tasks fit on a day.' },
  { at: 5.8, end: 9.4, title: 'Swipe when done', line: 'One move. No menus.' },
  { at: 9.4, end: 12.4, title: 'Start fresh tomorrow', line: 'Yesterday does not follow you.' },
];
const CTA = 12.4;

defineComposition({
  duration: 15.5,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, clamp, lerp } = api;
    api.fill(ctx, [SUN, DEEP]);
    // Slow rays behind everything.
    ctx.save();
    ctx.translate(safe.cx, safe.y + 620);
    ctx.rotate(t * 0.05);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-170, -1600); ctx.lineTo(170, -1600); ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Hook, then the product name stays at the top.
    const hook = 1 - ease.inCubic(prog(t, 2.5, 0.4));
    if (t < 3.0) {
      api.text(ctx, 'YOUR TO-DO LIST IS TOO LONG', safe.cx, safe.cy - 80, { size: 170, family: api.FONTS.impact, color: INK, alpha: hook * ease.outCubic(prog(t, 0.1, 0.4)), maxLines: 4 });
    }
    const brand = ease.outCubic(prog(t, 2.8, 0.5));
    api.text(ctx, 'Sunlist', safe.cx, safe.y + 62, { size: 104, family: api.FONTS.round, weight: 700, color: INK, alpha: brand, shrink: false });

    // The phone.
    const cta = ease.inOutCubic(prog(t, CTA, 0.6));
    const enter = ease.outBack(prog(t, 2.9, 0.7));
    const ph = { w: 460, h: 920 };
    const px = safe.cx, py = safe.y + 600 - lerp(0, 30, cta);
    ctx.save();
    ctx.translate(px, py + (1 - enter) * 2100);
    ctx.rotate(lerp(0.06, 0, cta) + Math.sin(t * 0.8) * 0.008);
    ctx.scale(lerp(1, 0.9, cta), lerp(1, 0.9, cta));
    api.shadow(ctx, 'rgba(60,25,0,0.45)', 80, 0, 40);
    ctx.fillStyle = '#1b1208';
    api.rrect(ctx, -ph.w / 2, -ph.h / 2, ph.w, ph.h, 70); ctx.fill();
    api.noShadow(ctx);
    const sc = { x: -ph.w / 2 + 20, y: -ph.h / 2 + 20, w: ph.w - 40, h: ph.h - 40 };
    ctx.save();
    api.rrect(ctx, sc.x, sc.y, sc.w, sc.h, 52); ctx.clip();
    const shot = api.img(`screen-${1 + POINTS.reduce((n, p, i) => (t >= p.at ? i : n), 0)}.png`);
    if (!api.cover(ctx, shot, sc.x, sc.y, sc.w, sc.h)) {
      // Drawn stand-in for the app's screen.
      ctx.fillStyle = CREAM; ctx.fillRect(sc.x, sc.y, sc.w, sc.h);
      api.text(ctx, 'Today', sc.x + 40, sc.y + 150, { size: 78, family: api.FONTS.round, weight: 700, color: INK, align: 'left', shrink: false });
      const left = TASKS.filter((x) => t < x.doneAt).length;
      api.text(ctx, left ? `${left} of 3 left` : 'All done', sc.x + 40, sc.y + 220, { size: 34, weight: 600, color: '#a5773a', align: 'left', shrink: false });
      const fresh = ease.inOutCubic(prog(t, POINTS[2].at + 0.4, 0.7));
      TASKS.forEach((task, i) => {
        const inK = ease.outBack(api.stagger(i, t, 3.5, 0.22, 0.45));
        const done = clamp(prog(t, task.doneAt, 0.45));
        const y = sc.y + 290 + i * 172;
        ctx.save();
        ctx.globalAlpha = clamp(inK) * (1 - fresh);
        ctx.translate(ease.outCubic(done) * 26 + fresh * sc.w, 0);
        ctx.fillStyle = done > 0.5 ? '#ffe9b8' : '#ffffff';
        api.rrect(ctx, sc.x + 28, y, sc.w - 56, 146, 30); ctx.fill();
        ctx.strokeStyle = done > 0.5 ? DEEP : '#e8d9bd'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(sc.x + 92, y + 73, 28, 0, Math.PI * 2); ctx.stroke();
        if (done > 0) {
          ctx.fillStyle = DEEP;
          ctx.beginPath(); ctx.arc(sc.x + 92, y + 73, 28 * ease.outBack(done), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(sc.x + 79, y + 74); ctx.lineTo(sc.x + 89, y + 85); ctx.lineTo(sc.x + 106, y + 62); ctx.stroke();
        }
        api.text(ctx, task.text, sc.x + 140, y + 75, { size: 36, weight: 700, color: api.rgba(INK, done > 0.5 ? 0.45 : 1), align: 'left', maxW: sc.w - 200 });
        if (done > 0) { ctx.strokeStyle = api.rgba(INK, 0.45); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(sc.x + 144, y + 76); ctx.lineTo(sc.x + 144 + (sc.w - 220) * ease.outCubic(done), y + 76); ctx.stroke(); }
        ctx.restore();
      });
      if (fresh > 0) {
        ctx.save(); ctx.globalAlpha = fresh;
        ctx.fillStyle = SUN;
        ctx.beginPath(); ctx.arc(sc.x + sc.w / 2, sc.y + 520 + (1 - fresh) * 200, 110, 0, Math.PI * 2); ctx.fill();
        api.text(ctx, 'A clean day', sc.x + sc.w / 2, sc.y + 720, { size: 54, family: api.FONTS.round, weight: 700, color: INK, shrink: false });
        ctx.restore();
      }
    }
    ctx.restore();
    ctx.fillStyle = '#1b1208';
    api.rrect(ctx, -70, -ph.h / 2 + 34, 140, 34, 17); ctx.fill();
    ctx.restore();

    // One selling point at a time, on a card to the left of the phone.
    POINTS.forEach((p, i) => {
      if (t < p.at || t >= p.end + 0.05) return;
      const k = ease.outBack(prog(t, p.at + 0.1, 0.5)), out = 1 - ease.inCubic(prog(t, p.end - 0.3, 0.3));
      const y = safe.y + 1066;
      ctx.save();
      ctx.globalAlpha = clamp(k) * out;
      ctx.translate(-(1 - clamp(k)) * 200, 0);
      api.shadow(ctx, 'rgba(60,25,0,0.3)', 40, 0, 16);
      ctx.fillStyle = INK;
      api.rrect(ctx, safe.x, y, safe.w, 246, 40); ctx.fill();
      api.noShadow(ctx);
      ctx.fillStyle = SUN;
      ctx.beginPath(); ctx.arc(safe.x + 84, y + 78, 44, 0, Math.PI * 2); ctx.fill();
      api.text(ctx, String(i + 1), safe.x + 84, y + 81, { size: 56, family: api.FONTS.impact, color: INK, shrink: false });
      api.text(ctx, p.title, safe.x + 152, y + 80, { size: 68, family: api.FONTS.round, weight: 700, color: CREAM, align: 'left', maxW: safe.w - 250 });
      api.text(ctx, p.line, safe.x + 44, y + 182, { size: 44, weight: 500, color: api.rgba(CREAM, 0.82), align: 'left', maxW: safe.w - 90 });
      ctx.restore();
    });

    // Call to action.
    if (t >= CTA) {
      const k = ease.outBack(prog(t, CTA + 0.35, 0.5));
      api.text(ctx, 'Three tasks a day. No more.', safe.cx, safe.y + 1100, { size: 62, family: api.FONTS.round, weight: 700, color: INK, alpha: clamp(k) });
      const pulse = 1 + 0.03 * Math.sin((t - CTA) * 6);
      ctx.save();
      ctx.translate(safe.cx, safe.y + 1236);
      ctx.scale(k * pulse, k * pulse);
      api.shadow(ctx, 'rgba(60,25,0,0.35)', 40, 0, 16);
      ctx.fillStyle = INK;
      api.rrect(ctx, -330, -66, 660, 132, 66); ctx.fill();
      api.noShadow(ctx);
      api.text(ctx, 'GET SUNLIST FREE', 0, 3, { size: 58, weight: 900, color: SUN, letterSpacing: 2, shrink: false });
      ctx.restore();
    }
    api.grain(ctx, t, 0.035);
  },
});
