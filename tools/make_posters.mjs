// Re-render the style posters (ui/samples/posters/*.jpg) after changing a sample.
//
//   python3 tools/serve.py &                 # demo server on :4173
//   npm i puppeteer-core sharp               # anywhere outside the repository is fine
//   CHROME=/path/to/chrome node tools/make_posters.mjs
//
// It opens every style's sample through the real interface, fails if a sample reports an
// error, and saves the frame at each sample's `posterAt` time.
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAMPLES } from '../ui/samples/index.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 1560 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await page.goto(process.env.URL || 'http://127.0.0.1:4173/ui/', { waitUntil: 'networkidle0' });
const ids = Object.keys(SAMPLES);
for (let i = 0; i < ids.length; i++) {
  await page.evaluate(() => document.querySelectorAll('.rail button')[1].click());
  await sleep(500);
  await page.evaluate((n) => document.querySelectorAll('.sheet .tile')[n].querySelector('.acts .btn').click(), i);
  await page.waitForFunction(() => document.querySelector('.studio .transport .time'), { timeout: 20000 });
  await sleep(2600);
  const err = await page.evaluate(() => document.querySelector('.stagemsg:not([hidden]) .err')?.textContent || null);
  if (err) throw new Error(`${ids[i]}: ${err}`);
  const total = await page.evaluate(() => document.querySelector('.transport .time small').textContent.replace(' / ', '').split(':').reduce((a, b) => a * 60 + Number(b), 0));
  await page.evaluate((v) => { const s = document.querySelector('.scrub'); s.value = String(Math.round(v * 1000)); s.dispatchEvent(new Event('input')); }, SAMPLES[ids[i]].posterAt / total);
  await sleep(400);
  const box = await page.evaluate(() => { const r = document.querySelector('.framebox').getBoundingClientRect(); return { x: r.x + 2, y: r.y + 2, width: r.width - 4, height: r.height - 4 }; });
  const png = await page.screenshot({ clip: box });
  await sharp(png).resize(360, 640).jpeg({ quality: 84 }).toFile(path.join(root, 'ui', 'samples', 'posters', `${ids[i]}.jpg`));
  console.log('poster', ids[i]);
}
await browser.close();
