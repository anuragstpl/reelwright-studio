// Sample for the Code terminal style: "Undo your last commit".
// A terminal window types commands and prints their output; a caption says what happened.

const BG = ['#0b1220', '#111a2e'], WIN = '#0f1722', BAR = '#1b2433';
const FG = '#d7e0ee', DIMC = '#6f7f97', GREEN = '#7ee787', YELLOW = '#f2cc60', RED = '#ff7b72', BLUE = '#79c0ff';
// Each line: when it starts, whether it is typed (a command) or printed (output).
const LINES = [
  { at: 2.2, cmd: 'git commit -m "quick fix"' },
  { at: 4.3, out: '[main 3f2a1c9] quick fix', color: DIMC },
  { at: 4.5, out: '3 files changed, 41 insertions(+)', color: DIMC },
  { at: 7.0, cmd: 'git reset --soft HEAD~1', mark: [10, 16] },
  { at: 10.4, cmd: 'git status' },
  { at: 11.7, out: 'Changes to be committed:', color: FG },
  { at: 11.9, out: '  modified:   app.js', color: GREEN },
  { at: 12.1, out: '  modified:   api.js', color: GREEN },
  { at: 12.3, out: '  new file:   notes.txt', color: GREEN },
];
const CAPTIONS = [
  { start: 0.2, end: 2.1, text: 'Committed too early?' },
  { start: 2.2, end: 6.6, text: 'Three files went in. One should not have.' },
  { start: 6.9, end: 10.2, text: 'This takes the commit back and keeps your work.' },
  { start: 10.4, end: 14.4, text: 'Everything is still staged. Fix it and commit again.' },
  { start: 14.5, end: 17.0, text: 'Soft reset. Nothing is lost.' },
];
const SIZE = 38, ROW = 60, CPS = 16;

defineComposition({
  duration: 17.0,

  render(ctx, t, api) {
    const { W, H, safe, ease, prog, clamp } = api;
    api.fill(ctx, BG);
    // A soft glow behind the window.
    ctx.fillStyle = api.radial(ctx, safe.cx, safe.y + 520, 60, 760, [[0, 'rgba(121,192,255,0.16)'], [1, 'rgba(121,192,255,0)']]);
    ctx.fillRect(0, 0, W, H);

    // Headline above the window.
    api.text(ctx, 'UNDO YOUR LAST COMMIT', safe.cx, safe.y + 70, { size: 88, family: api.FONTS.impact, color: '#ffffff', alpha: ease.outCubic(prog(t, 0.1, 0.5)), letterSpacing: 2, maxLines: 1 });

    const win = { x: safe.x, y: safe.y + 160, w: safe.w, h: 740 };
    const k = ease.outBack(prog(t, 0.4, 0.6));
    ctx.save();
    ctx.translate(safe.cx, win.y + win.h / 2);
    ctx.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k);
    ctx.translate(-safe.cx, -(win.y + win.h / 2));
    ctx.globalAlpha = clamp(k * 1.4);
    api.shadow(ctx, 'rgba(0,0,0,0.55)', 70, 0, 30);
    ctx.fillStyle = WIN;
    api.rrect(ctx, win.x, win.y, win.w, win.h, 28); ctx.fill();
    api.noShadow(ctx);
    ctx.save();
    api.rrect(ctx, win.x, win.y, win.w, win.h, 28); ctx.clip();
    ctx.fillStyle = BAR; ctx.fillRect(win.x, win.y, win.w, 78);
    [RED, YELLOW, GREEN].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(win.x + 48 + i * 42, win.y + 39, 13, 0, Math.PI * 2); ctx.fill(); });
    api.text(ctx, 'my-app  (main)', safe.cx, win.y + 40, { size: 32, family: api.FONTS.mono, weight: 500, color: DIMC, shrink: false });

    api.font(ctx, SIZE, api.FONTS.mono, 500);
    const charW = ctx.measureText('M').width;
    let row = 0;
    const x0 = win.x + 40, y0 = win.y + 140;
    LINES.forEach((l, i) => {
      if (t < l.at) return;
      const y = y0 + row * ROW;
      row += 1;
      if (l.cmd) {
        const typed = Math.min(l.cmd.length, Math.floor((t - l.at) * CPS));
        api.text(ctx, '$', x0, y, { size: SIZE, family: api.FONTS.mono, weight: 700, color: GREEN, align: 'left', shrink: false });
        // The part of the command this short is about gets a marker behind it.
        if (l.mark && typed >= l.mark[1]) {
          const m = ease.outCubic(prog(t, l.at + l.cmd.length / CPS + 0.15, 0.4));
          ctx.fillStyle = api.rgba(YELLOW, 0.26);
          ctx.fillRect(x0 + charW * (2 + l.mark[0]) - 6, y - 27, (charW * (l.mark[1] - l.mark[0]) + 12) * m, 54);
        }
        api.text(ctx, l.cmd.slice(0, typed), x0 + charW * 2, y, { size: SIZE, family: api.FONTS.mono, weight: 500, color: FG, align: 'left', maxW: 4000, shrink: false });
        const next = LINES[i + 1];
        const active = !next || t < next.at;
        if (active && (typed < l.cmd.length || Math.floor(t * 2.4) % 2 === 0)) {
          ctx.fillStyle = FG; ctx.fillRect(x0 + charW * (2 + typed) + 3, y - 26, charW * 0.6, 52);
        }
      } else {
        const a = ease.outCubic(prog(t, l.at, 0.2));
        api.text(ctx, l.out, x0, y, { size: SIZE, family: api.FONTS.mono, weight: 500, color: l.color, alpha: a, align: 'left', maxW: 4000, shrink: false });
      }
    });
    // An empty prompt once everything has run.
    if (t >= 13.2) {
      const y = y0 + row * ROW;
      api.text(ctx, '$', x0, y, { size: SIZE, family: api.FONTS.mono, weight: 700, color: GREEN, align: 'left', shrink: false });
      if (Math.floor(t * 2.4) % 2 === 0) { ctx.fillStyle = FG; ctx.fillRect(x0 + charW * 2 + 3, y - 26, charW * 0.6, 52); }
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.09)'; ctx.lineWidth = 2;
    api.rrect(ctx, win.x, win.y, win.w, win.h, 28); ctx.stroke();
    ctx.restore();

    // What the flag means, as a key under the window.
    const tip = ease.outCubic(prog(t, 8.7, 0.5)) * (1 - prog(t, 14.3, 0.3));
    if (tip > 0) {
      ctx.save(); ctx.globalAlpha = tip;
      ctx.fillStyle = api.rgba(YELLOW, 0.14);
      api.rrect(ctx, safe.x, win.y + win.h + 28, safe.w, 116, 24); ctx.fill();
      api.text(ctx, '--soft', safe.x + 36, win.y + win.h + 86, { size: 50, family: api.FONTS.mono, weight: 700, color: YELLOW, align: 'left', shrink: false });
      api.text(ctx, 'keeps your changes staged', safe.x + 250, win.y + win.h + 86, { size: 42, weight: 600, color: FG, align: 'left', maxW: safe.w - 280, maxLines: 1 });
      ctx.restore();
    }
    if (t >= 14.5) {
      const z = ease.outBack(prog(t, 14.55, 0.5));
      api.text(ctx, 'NOTHING IS LOST', safe.cx, win.y + win.h + 124, { size: 118, family: api.FONTS.impact, color: GREEN, alpha: clamp(z), shrink: true });
    }

    api.caption(ctx, t, CAPTIONS, { size: 54, color: '#ffffff', hi: BLUE, bg: 'rgba(8,12,22,0.86)', y: safe.y + safe.h - 70 });
    api.vignette(ctx, 0.4);
  },
});
