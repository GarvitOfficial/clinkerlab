import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync, rmSync } from 'fs';

const DIR = '/tmp/frames';
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const URL = process.env.URL || 'http://localhost:8088/';

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--force-device-scale-factor=1'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => {
  const v = document.querySelectorAll('.ladder-val')[2];
  return v && v.textContent !== '—';
}, null, { timeout: 25000 });

const cdp = await ctx.newCDPSession(page);
const frames = [];
cdp.on('Page.screencastFrame', async ({ data, sessionId, metadata }) => {
  frames.push({ data, ts: metadata.timestamp });
  try { await cdp.send('Page.screencastFrameAck', { sessionId }); } catch {}
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 72, maxWidth: 1440, maxHeight: 900, everyNthFrame: 1 });

const wait = (ms) => page.waitForTimeout(ms);
const smoothScroll = async (to, ms = 700) => {
  const from = await page.evaluate(() => window.scrollY);
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    await page.evaluate((y) => window.scrollTo(0, y), from + ((to - from) * i) / steps);
    await wait(ms / steps);
  }
};
const dragSlider = async (label, fromFrac, toFrac, ms = 1100) => {
  const el = page.locator(`input[aria-label="${label}"]`).first();
  const box = await el.boundingBox();
  if (!box) return;
  const y = box.y + box.height / 2;
  const x0 = box.x + box.width * fromFrac;
  const x1 = box.x + box.width * toFrac;
  await page.mouse.move(x0, y);
  await page.mouse.down();
  const steps = 16;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x0 + ((x1 - x0) * i) / steps, y);
    await wait(ms / steps);
  }
  await page.mouse.up();
};

await wait(4200);
await dragSlider('GGBS', 0.72, 0.0, 2200);      // clinker back in: carbon climbs
await wait(1800);
await dragSlider('GGBS', 0.0, 0.86, 2400);      // and out again
await wait(1500);
await page.getByRole('button', { name: /LC3 55%/ }).click();
await wait(2200);
await page.locator('select').nth(1).selectOption('XS3');
await wait(2600);
await page.locator('select').nth(1).selectOption('XC4');
await wait(1600);
await smoothScroll(780, 1400);
await wait(2600);
await smoothScroll(1560, 1400);
await wait(3200);
await smoothScroll(0, 1100);
await page.getByRole('tab', { name: 'Optimise' }).click();
await wait(3200);
await smoothScroll(660, 1500);
await wait(3400);
await smoothScroll(0, 900);
await wait(600);
await page.getByRole('button', { name: /Apply to design/i }).click();
await wait(3000);
await page.getByRole('tab', { name: 'Validation' }).click();
await wait(3000);
await smoothScroll(560, 1400);
await wait(2600);
await page.getByRole('tab', { name: 'Method' }).click();
await wait(3200);
await page.getByRole('tab', { name: 'Design' }).click();
await wait(2600);

await cdp.send('Page.stopScreencast');
await browser.close();

const t0 = frames[0].ts;
let prev = 0;
const list = [];
frames.forEach((f, i) => {
  const name = `frame-${String(i).padStart(5, '0')}.jpg`;
  writeFileSync(`${DIR}/${name}`, Buffer.from(f.data, 'base64'));
  const t = f.ts - t0;
  const dur = Math.max(0.03, t - prev);
  prev = t;
  list.push(`file '${name}'\nduration ${dur.toFixed(3)}`);
});
writeFileSync(`${DIR}/list.txt`, list.join('\n') + `\nfile '${`frame-${String(frames.length - 1).padStart(5, '0')}.jpg`}'\n`);
console.log('frames', frames.length, 'duration', prev.toFixed(1), 's', 'avg fps', (frames.length / prev).toFixed(1));
