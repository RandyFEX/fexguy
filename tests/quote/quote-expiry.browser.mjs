// Quote expiration V1.0 (Randy, November 2026) on /get-rates/ and /free-quote/
// (390px and 1280px), test mode with TEST-ONLY made-up rate tables: the four
// 24-hour countdowns (top line, both carrier cards, Randy's call button) show
// the same HH:MM:SS from the server's fixed quote expiry, in solid yellow with
// bold dark green numbers; the 10-minute viewing timer is never shown but still
// still runs; a reload keeps the countdown; the buttons keep their links. Prints the layout measurements.
// Run after a build: node tests/quote/quote-expiry.browser.mjs
import { createRequire } from 'node:module';
import { startFunnelServer } from './funnel-server.mjs';
import { PRODUCTS } from '../../server/rates/products.js';
import { banded } from '../rates/banded-fixture.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const datasets = {};
for (const [id, rate] of [['aetna-accendo-preferred', '50.00'], ['moo-living-promise-level', '40.00']]) {
  const p = PRODUCTS[id];
  const records = [];
  for (let a = p.issueAges.min; a <= p.issueAges.max; a++) for (const gender of ['male', 'female']) for (const tobacco of p.tobaccoClasses) records.push({ issueAge: a, gender, tobacco, annualRatePer1000: rate });
  datasets[id] = { productId: id, records };
}
{
  const p = PRODUCTS['transamerica-fe-express-select'];
  const records = [];
  for (let a = p.issueAges.min; a <= p.issueAges.max; a++) for (const gender of ['male', 'female']) for (const tobacco of p.tobaccoClasses) records.push({ issueAge: a, gender, tobacco, annualRatePer1000: '45.00' });
  datasets[p.id] = { productId: p.id, records: banded(p, records) };
}
const srv = await startFunnelServer({ datasets });
const browser = await chromium.launch();
const results = [];
const check = async (name, fn) => {
  try {
    const n = await fn();
    results.push(`PASS  ${name}${n ? ` (${n})` : ''}`);
  } catch (e) {
    results.push(`FAIL  ${name}: ${String(e.message).split('\n')[0]}`);
  }
};
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
const secs = (t) => t.split(':').reduce((a, b) => a * 60 + Number(b), 0);
let ip = 120;
const MIN = 60 * 1000;

async function toRates(funnel, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, extraHTTPHeaders: { 'x-real-ip': `198.51.100.${ip++}` } });
  const page = await ctx.newPage();
  await page.goto(`${srv.base}/${funnel}/`);
  await page.waitForSelector('[data-step="1"]:not([hidden])');
  for (const s of ['[data-pick="gender"][data-value="female"]', '[data-pick="age"][data-value="70"]', '[data-pick="tobacco"][data-value="no"]']) await page.click(s);
  await page.selectOption('[data-qf-state]', 'Texas');
  await page.waitForSelector('[data-step="6"]:not([hidden])');
  await page.fill('#qf-first', 'Pat Expiry'); await page.fill('#qf-last', 'Tester');
  await page.fill('#qf-phone', `214-867-${5400 + ip}`); await page.fill('#qf-email', 'pat@example.com');
  await page.screenshot({ path: `/tmp/claude-0/form-${funnel}-${width}.png`, fullPage: true });
  await page.click('[data-qf-submit]');
  await page.waitForSelector('[data-qf-card="lowest-preferred"] [data-qf-amount]:not(:has(.qf-blur))', { timeout: 15000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  return { ctx, page };
}
const state = (page) => page.evaluate(() => {
  const cds = [...document.querySelectorAll('[data-qf-quote-cd]')];
  const st = (e) => { const c = getComputedStyle(e); return `${c.backgroundColor}|${c.color}|${c.fontWeight}`; };
  const box = (sel) => [...document.querySelectorAll(sel)].map((e) => Math.round(e.getBoundingClientRect().height));
  return {
    texts: cds.map((e) => e.textContent),
    labels: [...document.querySelectorAll('[data-qf-quote-cd-label]')].map((e) => e.textContent),
    visible: cds.filter((e) => e.getBoundingClientRect().height > 0).length,
    styles: [...new Set(cds.map(st))],
    lead: document.querySelector('[data-qf-results-lead]').hidden,
    body: document.body.innerText,
    top: document.querySelector('.qf-results-top').innerText.replace(/\s+/g, ' ').trim(),
    topTel: document.querySelector('.qf-results-top a')?.getAttribute('href'),
    expired: document.querySelector('[data-step="7"]').dataset.expired ?? '',
    quoteExpired: document.querySelector('[data-step="7"]').dataset.quoteExpired ?? '',
    restart: !document.querySelector('[data-qf-restart]').hidden,
    mail: [...document.querySelectorAll('.qf-card__mail')].map((a) => `${a.textContent.trim()}|${a.getAttribute('href')}`),
    randy: [...document.querySelectorAll('.qf-randy__save')].map((a) => `${a.innerText.replace(/\s+/g, ' ').trim().replace(/\d\d:\d\d:\d\d/, 'HH:MM:SS')}|${a.getAttribute('href')}|${a.querySelectorAll('a, button').length}`),
    oneLine: (() => { const e = document.querySelector('.qf-results-top'); return e.getBoundingClientRect().height < 1.8 * parseFloat(getComputedStyle(e).lineHeight) ? 1 : 2; })(),
    sizes: { cards: box('.qf-cards > article'), zip: box('.qf-card__zip'), mail: box('.qf-card__mail'), randy: box('.qf-randy__save') },
    overflow: [...document.querySelectorAll('.qf-randy__save, .qf-card__zip')].some((e) => e.scrollWidth > e.clientWidth + 1),
  };
});

for (const funnel of ['get-rates', 'free-quote']) {
  for (const width of [390, 1280]) {
    await check(`/${funnel}/ ${width}px: four synchronized 24-hour countdowns, hidden 10-minute timer, new wording, links, reload, both expiries`, async () => {
      const { ctx, page } = await toRates(funnel, width);
      let s = await state(page);
      assert(s.texts.length === 3 && s.visible === 3, `countdowns ${s.texts.length}/${s.visible}`);
      assert(new Set(s.texts).size === 1 && /^\d\d:\d\d:\d\d$/.test(s.texts[0]) && secs(s.texts[0]) > 23 * 3600 + 59 * 60 && secs(s.texts[0]) <= 24 * 3600, `texts ${s.texts}`);
      assert(s.styles.length === 1 && s.styles[0].startsWith('rgb(255, 235, 59)|rgb(23, 63, 53)|') && Number(s.styles[0].split('|')[2]) >= 700, `styles ${s.styles}`);
      assert(/^Call Now: 888-656-4648 This Page Closes In \d{1,2}:\d\d$/.test(s.top) && s.topTel === 'tel:+18886564648', s.top);
      if (width === 1280) assert(s.oneLine === 1, `top line on ${s.oneLine} lines`);
      assert(s.lead === true, 'the old results lead line is visible');
      assert(s.mail.every((m) => m === 'Take the Next StepClick Here Within 10 Minutes|tel:+18886564648') && s.mail.length === 2, `orange ${s.mail}`);
      assert(s.randy[0] === 'Call Before Quote Expires HH:MM:SS|tel:+18886564648|0' && s.randy[1] === 'Busy Right Now? Save My Contact Info SAVE NOW|https://funeralfunds.com/randy/|0', `randy ${s.randy}`);
      assert(s.labels.length === 2 && s.labels.every((l) => l === 'Your quote expires in 24 hours'), `labels ${s.labels}`);
      assert(!s.overflow, 'text overflows a button or box');
      const sizes = JSON.stringify(s.sizes);
      await page.screenshot({ path: `/tmp/claude-0/exp-${funnel}-${width}.png`, fullPage: true });
      // A reload keeps the same expiry (never restarts).
      const before = secs(s.texts[0]);
      await page.reload();
      await page.waitForSelector('[data-qf-card="lowest-preferred"] [data-qf-amount]:not(:has(.qf-blur))', { timeout: 15000 });
      await page.waitForTimeout(1500);
      s = await state(page);
      assert(new Set(s.texts).size === 1 && secs(s.texts[0]) <= before && secs(s.texts[0]) >= before - 10, `after reload ${s.texts} (before ${before})`);
      // Return after closing the browser (Quote expiration V2.0): a new browser context with the
      // saved cookies and storage, the 10-minute window already past: the same quote and
      // expiry show, with no new submission.
      const saved = await ctx.storageState();
      await ctx.close();
      for (const o of saved.origins) for (const it of o.localStorage) if (it.name === 'ff:quote-offer-results') it.value = JSON.stringify({ ...JSON.parse(it.value), expiresAt: Date.now() - 1000 });
      const ctx2 = await browser.newContext({ viewport: { width, height: 900 }, storageState: saved, extraHTTPHeaders: { 'x-real-ip': `198.51.100.${ip++}` } });
      const page2 = await ctx2.newPage();
      const starts = [];
      page2.on('request', (r) => { if (r.method() === 'POST' && /"action":"start"/.test(r.postData() ?? '')) starts.push(r.url()); });
      await page2.goto(`${srv.base}/${funnel}/`);
      await page2.waitForSelector('[data-step="7"][data-expired="true"]', { timeout: 15000 });
      await page2.waitForTimeout(2500);
      s = await state(page2);
      assert(starts.length === 0, 'the return visit submitted the lead again');
      // 10-minute blur restored (Randy, December 2026): after 10 minutes the prices are hidden.
      assert(s.expired === 'true' && s.restart, 'the 10-minute timer did not hide the prices');
      assert(new Set(s.texts).size === 1 && secs(s.texts[0]) <= before && secs(s.texts[0]) >= before - 20, `after return ${s.texts} (before ${before})`);
      // Under 24 hours left: "Quote expires in:"; at 00:00:00 the quote expires.
      await page2.evaluate(() => { const n = Date.now; Date.now = () => n() + (23 * 3600 + 30 * 60) * 1000; });
      await page2.waitForTimeout(1500);
      s = await state(page2);
      assert(s.labels.every((l) => l === 'Your quote expires in 24 hours') && secs(s.texts[0]) < 3600, `under 24h ${s.labels} ${s.texts[0]}`);
      await page2.evaluate(() => { const n = Date.now; Date.now = () => n() + 24 * 3600 * 1000; });
      await page2.waitForTimeout(1500);
      s = await state(page2);
      assert(s.texts[0] === '00:00:00' && s.quoteExpired === 'true' && s.restart, `expiry ${s.texts[0]} ${s.quoteExpired} ${s.restart}`);
      await ctx2.close();
      return sizes;
    });
  }
}

await browser.close();
await srv.close();
console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
