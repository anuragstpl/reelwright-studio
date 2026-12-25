// Draws a small picture of every generated preview of the explainer-video collection.
//
//   python3 tools/serve.py 4173 &            (serves the UI)
//   node tools/make_xv_posters.mjs <out-dir>  (needs puppeteer-core and Chrome; writes <id>.jpg at full size)
//
// The frames come from the Studio's own player, so a picture is exactly what the sample shows at 4 s.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const out = process.argv[2];
if (!out) throw new Error('Give the folder to write the pictures to.');
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--disable-gpu', '--font-render-hinting=none', '--no-proxy-server'] });
const page = await browser.newPage();
await page.setViewport({ width: 900, height: 900 });
await page.goto(process.env.STUDIO_URL || 'http://127.0.0.1:4173/ui/', { waitUntil: 'networkidle0' });
const ids = await page.evaluate(async () => {
  const { SAMPLES } = await import('/ui/samples/index.js');
  const { Player } = await import('/ui/js/player.js');
  const box = document.createElement('div');
  box.className = 'framebox';
  box.style.cssText = 'position:fixed;left:0;top:0;height:320px;z-index:99';
  document.body.append(box);
  window.__poster = { player: new Player(box), samples: SAMPLES };
  return Object.keys(SAMPLES).filter((id) => SAMPLES[id].generated);
});
let done = 0;
for (const id of ids) {
  const b64 = await page.evaluate(async (styleId) => {
    const { loadSample } = await import('/ui/samples/index.js');
    const s = await loadSample(styleId);
    const m = await window.__poster.player.load(s.scene, [], 0, s.script.beats);
    const bytes = new Uint8Array(await window.__poster.player.renderFrame(Math.round(4 * m.fps), 'image/jpeg', 0.9));
    let str = '';
    for (let i = 0; i < bytes.length; i += 0x8000) str += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(str);
  }, id);
  fs.writeFileSync(`${out}/${id}.jpg`, Buffer.from(b64, 'base64'));
  done += 1;
}
console.log(`${done} pictures written to ${out}`);
await browser.close();
