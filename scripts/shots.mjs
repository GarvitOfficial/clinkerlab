import { chromium } from 'playwright-core';
import { mkdirSync } from 'fs';

const OUT = 'assets/screenshots';
const URL = process.env.URL || 'http://localhost:8088/';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => {
  const v = document.querySelectorAll('.ladder-val')[2];
  return v && v.textContent !== '—';
}, null, { timeout: 25000 });
await page.waitForTimeout(700);

const shot = async (name) => { await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('shot', name); };
const scrollToEl = async (sel, delta = -70) => {
  await page.evaluate(({ sel, delta }) => {
    const el = document.querySelector(sel);
    if (!el) return;
    window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY + delta));
  }, { sel, delta });
  await page.waitForTimeout(450);
};

await shot('01-design');
await scrollToEl('.results .panel:nth-of-type(2)', -90);
await shot('02-composition');
await scrollToEl('.grid-2', -90);
await shot('03-compliance');

await page.evaluate(() => window.scrollTo(0, 0));
await page.getByRole('tab', { name: 'Optimise' }).click();
await page.waitForTimeout(1200);
await shot('04-optimise');
await page.evaluate(() => window.scrollTo(0, 640));
await page.waitForTimeout(400);
await shot('05-frontier');

await page.evaluate(() => window.scrollTo(0, 0));
await page.getByRole('tab', { name: 'Validation' }).click();
await page.waitForTimeout(700);
await shot('06-validation');

await page.getByRole('tab', { name: 'Method' }).click();
await page.waitForTimeout(500);
await shot('07-method');
await page.evaluate(() => window.scrollTo(0, 900));
await page.waitForTimeout(400);
await shot('08-method-provenance');

await page.getByRole('tab', { name: 'Design' }).click();
await page.waitForTimeout(400);
await page.pdf({ path: 'assets/clinkerlab-mix-sheet.pdf', format: 'A4', printBackground: true, margin: { top: '16mm', bottom: '16mm', left: '16mm', right: '16mm' } });
console.log('pdf written');

const mob = await browser.newContext({ viewport: { width: 414, height: 896 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const mp = await mob.newPage();
await mp.goto(URL, { waitUntil: 'networkidle' });
await mp.waitForTimeout(2500);
await mp.screenshot({ path: `${OUT}/09-mobile.png` });
await mp.evaluate(() => window.scrollTo(0, 900));
await mp.waitForTimeout(400);
await mp.screenshot({ path: `${OUT}/10-mobile-mix.png` });
console.log('mobile shots');
await browser.close();
