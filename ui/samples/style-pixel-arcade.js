// Sample for the Pixel arcade style: a side-scrolling level drawn on a coarse pixel grid.

const P = 20;                                    // one "pixel" is 20 real pixels
const PAL = { k: '#1a1c2c', r: '#e43b44', s: '#f4c9a0', w: '#ffffff', b: '#3978a8', y: '#ffcd75', p: '#7b4fa3', g: '#38b764' };
const HERO = ['..kkkkkk..', '.krrrrrrk.', '.krrrrrrk.', '.kskssksk.', '.kssssssk.', '..kkkkkk..', '.kbbbbbbk.', 'kskbbbbksk', '.kkbbbbkk.'];
const LEGS = {
  a: ['..kbkkbk..', '..kk..kk..', '.kkk..kkk.'],
  b: ['..kbkkbk..', '...kkkk...', '..kkkkk...'],
  jump: ['.kkbkkbkk.', '.kk....kk.', '..........'],
};
const MAIL = ['kkkkkkkkkk', 'kwkwwwwkwk', 'kwwkwwkwwk', 'kwwwkkwwwk', 'kwwwwwwwwk', 'kwwwwwwwwk', 'kkkkkkkkkk'];
const DIARY = ['kkkkkkkkkk', 'krrrrrrrrk', 'kwwwwwwwwk', 'kwkwkwkwwk', 'kwwwwwwwwk', 'kwkwkwkwwk', 'kkkkkkkkkk'];
const COIN = ['.kkkk.', 'kyyyyk', 'kywyyk', 'kywyyk', 'kyyyyk', '.kkkk.'];
const HEART = ['.kk.kk.', 'krrkrrk', 'krrrrrk', '.krrrk.', '..krk..', '...k...'];
const BOSS = ['kkkkkkkkkkkk', 'kppppppppppk', 'kpkkppppkkpk', 'kpwkppppwkpk', 'kppppppppppk', 'kppkkkkkkppk', 'kppkwkwkwkpk', 'kppppppppppk', 'kkkkkkkkkkkk', '.kk......kk.'];

const GY = 1200, HX = 240, SPEED = 460, START = 1.6, STOP = 10.6;
const HURDLES = [{ at: 3.4, rows: MAIL, label: 'EMAIL' }, { at: 5.8, rows: DIARY, label: 'MEETING' }, { at: 8.2, rows: MAIL, label: 'EMAIL' }];
const COINS = [4.6, 7.0, 9.3];
const snap = (v) => Math.round(v / P) * P;

function sprite(ctx, rows, x, y, size = P) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '.') continue;
      ctx.fillStyle = PAL[row[i]];
      ctx.fillRect(x + i * size, y + j * size, size, size);
    }
  });
}

defineComposition({
  duration: 16.0,

  render(ctx, t, api) {
    const { W, H, safe, prog, clamp } = api;
    const label = (str, x, y, size, color, o = {}) => api.text(ctx, str, snap(x), snap(y), { size, family: api.FONTS.mono, weight: 800, color, shrink: false, ...o });
    // How far the world has scrolled. It slows to a stop when the boss arrives.
    const run = clamp((t - START) / (STOP - START)) * (STOP - START);
    const brake = prog(t, STOP, 0.6);
    const wx = SPEED * (run + (brake - brake * brake / 2) * 0.6);
    const shake = t > 11.75 && t < 12.1 ? snap(Math.sin(t * 60) * 16) : 0;
    ctx.save();
    ctx.translate(0, shake);

    // Sky in flat bands, a sun, clouds and stepped hills.
    ['#3b5dc9', '#41a6f6', '#73eff7'].forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, i * 420 - 40, W, 500); });
    ctx.fillStyle = '#ffcd75';
    ctx.fillRect(760, 380, 160, 160); ctx.fillRect(740, 400, 200, 120); ctx.fillRect(780, 360, 120, 200);
    ctx.fillStyle = '#ffffff';
    for (const [cx, cy] of [[100, 520], [620, 700], [1100, 440]]) {
      const x = snap(((cx - wx * 0.12) % 1400 + 1400) % 1400 - 200);
      ctx.fillRect(x, cy, 240, 60); ctx.fillRect(x + 40, cy - 40, 120, 40); ctx.fillRect(x + 120, cy - 60, 60, 20);
    }
    ctx.fillStyle = '#3978a8';
    for (let i = -1; i < 16; i++) {
      const hh = [140, 220, 300, 220, 160, 100, 180, 260][((i + Math.floor(wx * 0.3 / 100)) % 8 + 8) % 8];
      ctx.fillRect(snap(i * 100 - ((wx * 0.3) % 100)), GY - hh, 100, hh);
    }
    // Ground.
    ctx.fillStyle = '#a05b35'; ctx.fillRect(0, GY, W, H - GY);
    ctx.fillStyle = PAL.g; ctx.fillRect(0, GY, W, P * 2);
    ctx.fillStyle = '#7a4128';
    for (let i = -1; i < 16; i++) for (let j = 0; j < 9; j++) ctx.fillRect(snap(i * 80 + (j % 2) * 40 - (wx % 80)), GY + 80 + j * 80, P, P);

    // Hurdles and coins sit at the world position the hero reaches at their time.
    const screenX = (at) => snap(HX + SPEED * (at - START) - wx);
    let jump = 0, score = 0;
    for (const h of HURDLES) {
      const x = screenX(h.at);
      sprite(ctx, h.rows, x, GY - 140);
      label(h.label, x + 100, GY - 200, 56, PAL.k, { stroke: PAL.w, strokeWidth: 10 });
      const k = (t - (h.at - 0.5)) / 1.0;
      if (k > 0 && k < 1) jump = Math.sin(k * Math.PI) * 340;
      if (t > h.at + 0.5) score += 50;
    }
    for (const at of COINS) {
      const got = t - at;
      if (got < 0) {
        const squeeze = [1, 0.6, 0.2, 0.6][Math.floor(t * 8) % 4];
        ctx.save();
        ctx.translate(screenX(at) + 100, 0); ctx.scale(squeeze, 1);
        sprite(ctx, COIN, -60, GY - 200);
        ctx.restore();
      } else {
        score += 100;
        if (got < 0.7) label('+100', HX + 100, GY - 300 - got * 200, 56, PAL.y, { stroke: PAL.k, strokeWidth: 10 });
      }
    }

    // The boss drops in from the right.
    const bossIn = prog(t, 10.9, 0.85);
    if (bossIn > 0) {
      const bx = snap(W + 80 - 600 * bossIn), by = snap(GY - 400 - (1 - bossIn) * 500 + (bossIn >= 1 ? Math.sin(t * 5) * 12 : 0));
      sprite(ctx, BOSS, bx, by, 40);
      if (bossIn >= 1) label('DEADLINE', bx + 240, by - 60, 64, PAL.r, { stroke: PAL.k, strokeWidth: 12 });
    }

    // The hero: two running frames, one for the air, and a start when the boss lands.
    const running = t > START && t < STOP + 0.5;
    const legs = jump > 0 ? LEGS.jump : running && Math.floor(t * 10) % 2 ? LEGS.b : LEGS.a;
    const hy = snap(GY - 240 - jump);
    sprite(ctx, HERO, HX, hy);
    sprite(ctx, legs, HX, hy + 180);
    if (t > 11.8 && t < 13.4 && Math.floor(t * 6) % 2 === 0) label('!', HX + 100, hy - 70, 120, PAL.r, { stroke: PAL.w, strokeWidth: 12 });
    ctx.restore();

    // Score and lives.
    label(`SCORE ${String(score).padStart(4, '0')}`, safe.x, safe.y + 40, 56, PAL.w, { align: 'left', stroke: PAL.k, strokeWidth: 12 });
    for (let i = 0; i < 3; i++) sprite(ctx, HEART, safe.x + safe.w - 240 + i * 80, safe.y + 10, 10);

    // Title card, then the cliffhanger.
    if (t < START) {
      label('LEVEL 1', safe.cx, safe.cy - 260, 170, PAL.w, { stroke: PAL.k, strokeWidth: 22 });
      if (Math.floor(t * 4) % 2 === 0) label('MONDAY', safe.cx, safe.cy - 110, 90, PAL.y, { stroke: PAL.k, strokeWidth: 16 });
    }
    if (t >= 13.4) {
      const bar = snap(prog(t, 13.4, 0.4) * 420);
      ctx.fillStyle = PAL.k;
      ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar - 300, W, bar + 300);
      if (t > 13.9) label('TO BE CONTINUED', safe.cx, 280, 84, PAL.w);
      if (t > 14.5 && Math.floor(t * 3) % 2 === 0) label('FOLLOW FOR LEVEL 2', safe.cx, 1400, 62, PAL.y);
    }
  },
});
