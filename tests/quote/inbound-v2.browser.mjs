// Inbound Pricing Funnel V2.0/V2.7 (Randy, December 2026): the owner test page /test/get-rates/ (signed in at /test/,
// production settings: nothing reaches Agent CRM) runs the /get-rates/ calculation-to-connection flow with the real
// /api/quote/ and /api/price-explorer/ handlers (preview mode, TEST-ONLY flat rates) and a mocked Live Connect API
// (no calls are placed). Run after a build: node tests/quote/inbound-v2.browser.mjs
import { createRequire } from 'node:module';
import { startFunnelServer, OWNER_TEST_PASSWORD } from './funnel-server.mjs';
import { PRODUCTS } from '../../server/rates/products.js';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const datasets = {};
for (const [id, rate] of [['aetna-accendo-preferred', '50.00'], ['moo-living-promise-level', '40.00'], ['transamerica-fe-express-select', '45.00']]) {
  const p = PRODUCTS[id];
  const records = [];
  for (let a = p.issueAges.min; a <= p.issueAges.max; a++)
    for (const gender of ['male', 'female']) for (const tobacco of p.tobaccoClasses) for (const band of p.bands ?? [null]) records.push({ issueAge: a, gender, tobacco, annualRatePer1000: rate, ...(band ? { band: band.id ?? band } : {}) });
  datasets[id] = { productId: id, records };
}
const srv = await startFunnelServer({ datasets, ownerTest: true, production: true });
const browser = await chromium.launch();
let fails = 0;
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) fails++; };

async function run(purpose, available, shot) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], extraHTTPHeaders: { 'x-real-ip': `198.51.100.${Math.floor(Math.random() * 200) + 20}` } });
  const page = await ctx.newPage();
  const events = [], lc = [];
  await page.addInitScript(() => {
    window.__ev = []; addEventListener('ff:funnel', (e) => window.__ev.push(e.detail.name));
    navigator.mediaDevices.getUserMedia = async () => { window.__mic = (window.__mic ?? 0) + 1; throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); };
  });
  await page.route('**/api/live-connect/', async (r) => { const b = JSON.parse(r.request().postData() ?? '{}'); lc.push(b.action + (b.event ? `:${b.event}` : '')); await r.fulfill({ json: b.action === 'presence' ? { available } : { ok: true } }); });
  await page.goto(`${srv.base}/test/get-rates/`);
  await page.waitForURL(/\/test\/$/); // no test cookie: back to the sign-in page
  await page.fill('input[name="password"]', OWNER_TEST_PASSWORD);
  await page.click('button[type="submit"]');
  await page.click('a[href="/test/get-rates/"]');
  await page.waitForURL(/\/test\/get-rates\/$/);
  await page.waitForSelector('[data-step="1"]:not([hidden])');
  ok((await page.textContent('#qf-s1')) === 'Show me quotes for a...' && (await page.isVisible('text=Get Started in Less Than 30 Seconds')) && (await page.textContent('[data-qf-submit] .qf-split__main')) === 'CALCULATE PRICES NOW', 'V2.3 copy replacements');
  for (const s of ['[data-pick="gender"][data-value="male"]', '[data-pick="age"][data-value="65"]', '[data-pick="tobacco"][data-value="no"]']) await page.click(s);
  await page.selectOption('[data-qf-state]', 'Kentucky');
  await page.waitForSelector('[data-step="6"]:not([hidden])');
  await page.fill('#qf-first', 'Test'); await page.fill('#qf-last', 'Visitor');
  await page.fill('#qf-phone', `214-867-${5300 + Math.floor(Math.random() * 600)}`); await page.fill('#qf-email', 'test@example.com');
  await page.click('[data-qf-submit]');
  await page.waitForSelector('[data-v2-calc]:not([hidden])', { timeout: 15000 });
  const texts = await page.$$eval('[data-v2-step-text]', (els) => els.map((e) => e.textContent));
  const strong = await page.$$eval('[data-v2-step-text] strong', (els) => els.map((e) => [e.textContent, getComputedStyle(e).color, getComputedStyle(e).fontWeight]));
  ok(strong.length === 3 && strong.every(([, c, w]) => c === 'rgb(23, 63, 53)' && Number(w) >= 700), `categories bold dark green: ${JSON.stringify(strong[0])}`);
  const t0 = Date.now();
  ok(JSON.stringify(texts) === JSON.stringify(['burial', 'cremation', 'funeral'].map((k) => `Checking for ${k.toUpperCase()} insurance rates for a 65-year-old male in Kentucky.`)), `statements: ${texts[0]}`);
  await page.waitForFunction(() => document.querySelectorAll('[data-v2-track] img').length > 0, null, { timeout: 8000 });
  const x1 = await page.$eval('[data-v2-track]', (e) => e.style.transform); await page.waitForTimeout(400);
  const x2 = await page.$eval('[data-v2-track]', (e) => e.style.transform);
  const logos = await page.$$eval('[data-v2-track] img', (els) => els.map((e) => e.getAttribute('src')));
  ok(x1 !== x2 && new Set(logos).size === logos.length, `logos scrolling, no duplicates: ${logos.join(', ')}`);
  ok(!(await page.isVisible('#v2-done-h')), 'completion not shown during calculation');
  if (shot) await page.screenshot({ path: `${shot}-calc.png` });
  await page.waitForSelector('#v2-done-h', { state: 'visible', timeout: 20000 });
  ok(Date.now() - t0 >= 8500, `calculation readable (${Date.now() - t0} ms)`);
  ok((await page.textContent('#v2-done-h')) === "We've located multiple coverage options." && (await page.textContent('[data-v2-checking]')).includes('Checking which plan will be right for you...'), 'completion headline and checking line');
  const st = await page.$$eval('[data-v2-step]', (els) => els.map((e) => e.dataset.state));
  ok(st.every((s) => s === 'done') && !(await page.isVisible('[data-v2-logos]')), 'all three green checks; logos removed at completion');
  await page.waitForSelector('[data-v2-purpose]:not([hidden])', { timeout: 5000 });
  if (shot) await page.screenshot({ path: `${shot}-purpose.png` });
  await page.click(`[data-v2-pick="${purpose}"]`);
  await page.waitForSelector('[data-v2-plans]:not([hidden])', { timeout: 3000 });
  const tPick = Date.now();
  const want0 = { burial: 'BURIAL', cremation: 'CREMATION', other: 'FUNERAL EXPENSE' }[purpose];
  const plans = await page.$eval('[data-v2-plans]', (e) => [e.textContent.trim(), getComputedStyle(e.querySelector('strong')).color]);
  ok(plans[0] === `Checking available plans for your ${want0} needs...` && plans[1] === 'rgb(23, 63, 53)' && !(await page.isVisible('[data-v2-purpose]')), `processing statement (${purpose})`);
  await page.waitForSelector('[data-v2-final]:not([hidden])', { timeout: 12000 });
  ok(Date.now() - tPick >= 2700 && !(await page.isVisible('[data-v2-plans]')), `about 3 seconds, then the final screen (${Date.now() - tPick} ms)`);
  const want = { burial: 'burial', cremation: 'cremation', other: 'funeral expense' }[purpose];
  ok(!(await page.$('.v2-let')) && !/low-cost options/.test(await page.$eval('[data-v2-root]', (e) => e.innerText)), `low-cost sentence removed (${purpose})`);
  ok(!(await page.isVisible('[data-v2-done]')) && !(await page.isVisible('[data-v2-calc]')), 'final screen replaces previous screens');
  const order = await page.$eval('[data-v2-final]', (f) => [...f.querySelectorAll('.v2-bigcheck,#v2-perfect,.v2-urgent,[data-v2-avail],[data-v2-connect],.v2-nodial,.v2-randy')].filter((e) => e.offsetParent).map((e) => e.className || e.id));
  ok(available ? order.join('|') === 'v2-bigcheck|v2-h|v2-urgent|v2-avail|v2-btn|v2-nodial|v2-randy' : order.join('|') === 'v2-bigcheck|v2-h|v2-urgent|v2-randy', `final order: ${order.join(', ')}`);
  ok((await page.textContent('#v2-perfect')) === 'Process Complete!' && (await page.textContent('.v2-urgent')) === 'You will lose your eligibility through us once you leave this page.', 'Process Complete! and eligibility line exact');
  if (available) ok((await page.$eval('[data-v2-connect]', (b) => b.innerText.replace(/\s+/g, ' ').trim())) === 'CLICK HERE To Connect With a Live Agent With Access to Affordable Plans You Qualify For' && (await page.$$('[data-v2-arrow]')).length === 6 && (await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) && (await page.$$('[data-v2-connect] svg')).length === 2 && (await page.$eval('[data-v2-connect]', (b) => [getComputedStyle(b).backgroundColor, getComputedStyle(b.querySelector('.v2-btn__main')).color, getComputedStyle(b.querySelector('svg')).color, getComputedStyle(b.querySelector('.v2-btn__main')).fontWeight].join('|'))) === 'rgb(255, 165, 0)|rgb(0, 0, 0)|rgb(0, 0, 0)|800' && (await page.textContent('.v2-nodial')) === 'No dialing required.', 'orange button, exact black wording, two black handsets; No dialing required.');
  ok((await page.isVisible('[data-v2-avail]')) === available, `available-now line ${available ? 'shown' : 'hidden'} (presence ${available})`);
  ok((await page.isVisible('[data-v2-connect]')) === available, `green Live Connect button ${available ? 'shown' : 'replaced by the after-hours fallback'}`);
  const body = await page.$eval('[data-v2-root]', (e) => e.innerText);
  ok(!/\$\s?\d/.test(body), 'no premium or coverage amount anywhere in the flow');
  await page.waitForTimeout(600);
  const rec = (await (await fetch(`${srv.base}/__evidence/?ns=owner-test`)).json()).filter((r) => r.firstName?.startsWith('Test'));
  const mine = rec.find((r) => r.purpose?.value === purpose);
  ok(mine && mine.purpose.label, `purpose saved on the existing lead (${mine?.purpose?.label})`);
  if (shot) { await page.$eval('[data-v2-final]', (e) => e.scrollIntoView()); await page.screenshot({ path: `${shot}-final.png`, fullPage: false }); }
  if (available) {
    ok(!lc.some((a) => a.startsWith('event:click')) && !(await page.evaluate(() => window.__mic)), 'no call or microphone before the click');
    await page.click('[data-v2-connect]');
    await page.waitForTimeout(800);
    ok(lc.includes('event:click') && (await page.evaluate(() => window.__mic)) === 1, 'click starts the existing Live Connect call (microphone asked)');
    const ev = await page.evaluate(() => window.__ev);
    ok(['quote_pricing_complete', 'quote_purpose_selected', 'quote_live_click', 'quote_live_failed'].every((n) => ev.includes(n)), `GA4 milestones: ${ev.filter((n) => /pricing_complete|purpose|live_/.test(n)).join(', ')}`);
  }
  await ctx.close();
  return rec.length;
}
const S = process.env.SHOTS;
await run('burial', true, S && `${S}/v2-burial`);
await run('cremation', false, S && `${S}/v2-off`);
await run('other', true);
const all = (await (await fetch(`${srv.base}/__evidence/?ns=owner-test`)).json()).filter((r) => r.firstName?.startsWith('Test'));
ok(all.length === 3 && all.every((r) => r.purpose && r.ownerTest), `one owner-test lead per visit, each with its purpose (${all.length})`);
const prod = await (await fetch(`${srv.base}/__evidence/?ns=production`)).json();
ok(prod.length === 0 && srv.crm.calls.length === 0, `no production lead and no Agent CRM call (${prod.length}, ${srv.crm.calls.length})`);
await browser.close(); await srv.close();
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
