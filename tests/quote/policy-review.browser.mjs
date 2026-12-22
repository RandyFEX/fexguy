// Policy Review CTA V1.0 browser test: the section under the article Get Pricing module opens the
// quote funnel with a policy-review intent, the funnel acknowledges it, and the intent reaches the
// saved lead record with the article's attribution. Built site + real handlers (preview test mode:
// nothing sent). Run after a build: node tests/quote/policy-review.browser.mjs (screenshots: OUT=<dir>)
import { createRequire } from 'node:module';
import { startFunnelServer } from './funnel-server.mjs';
import { crmNote } from '../../server/quote/crm.js';
import { dialerPayload } from '../../server/quote/dialer.js';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const srv = await startFunnelServer();
const OUT = process.env.OUT ?? '';
const ARTICLE = '/burial-insurance/cancer/';
const browser = await chromium.launch();
const results = [];
const check = async (name, fn) => { try { await fn(); results.push(`PASS  ${name}`); } catch (e) { results.push(`FAIL  ${name}: ${String(e.message).split('\n')[0]}`); } };
const assert = (c, m) => { if (!c) throw new Error(m); };
const evidence = async () => (await (await fetch(`${srv.base}/__evidence/`)).json());

for (const [label, opts, sel] of [['desktop', { viewport: { width: 1280, height: 900 } }, '.gp--article-aside [data-pr-link]'], ['phone', { ...devices['iPhone 13'] }, '.gp--inline [data-pr-link]']]) {
  await check(`${label}: the CTA sits under the quote choices, opens the funnel with the review note, and the lead record carries the intent and the article`, async () => {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    await page.goto(srv.base + ARTICLE);
    const box = page.locator(sel).locator('xpath=ancestor::*[@data-get-prices][1]');
    await page.addStyleTag({ content: '.gp--article-aside{position:static!important;max-height:none!important;overflow:visible!important}' });
    await box.scrollIntoViewIfNeeded();
    if (OUT) await box.screenshot({ path: `${OUT}/policy-review-${label}.png` });
    const text = (await box.innerText()).replace(/\s+/g, ' ');
    for (const t of ['Already Have Burial Insurance?', 'Save Up to', '50%', 'On Your Premium', 'SCHEDULE A FREE POLICY REVIEW', 'Potential savings vary by policy and eligibility.']) assert(text.includes(t), `missing "${t}"`);
    await page.click(sel);
    await page.waitForURL(/\/free-quote\//);
    assert(await page.isVisible('[data-qf-policy-review]'), 'no policy review note');
    assert(!/entry=|origin=/.test(page.url()), `parameters left in ${page.url()}`);
    if (OUT) await page.screenshot({ path: `${OUT}/policy-review-funnel-${label}.png` });
    const before = (await evidence()).length;
    await page.click('[data-pick="gender"][data-value="male"]');
    await page.click('[data-pick="age"][data-value="60"]');
    await page.click('[data-pick="tobacco"][data-value="no"]');
    await page.selectOption('[data-qf-state]', 'Ohio');
    await page.fill('#qf-first', 'TEST Review'); await page.fill('#qf-last', 'Tester');
    await page.fill('#qf-phone', label === 'desktop' ? '972-867-5311' : '214-867-5307'); await page.fill('#qf-email', 'test@example.com');
    await page.click('[data-qf-contact] button[type="submit"]');
    let recs = [];
    for (let i = 0; i < 60 && recs.length <= before; i++) { await page.waitForTimeout(250); recs = await evidence(); }
    assert(recs.length === before + 1, `records ${recs.length} vs ${before}`);
    const r = recs[recs.length - 1];
    assert(r.source?.leadIntent === 'policy-review', `leadIntent ${r.source?.leadIntent}`);
    assert(r.source?.entryType === 'article-sidebar' && r.source?.originUrl?.endsWith(ARTICLE), `entry ${JSON.stringify(r.source)}`);
    assert(crmNote(r).includes('REQUEST: FREE POLICY REVIEW'), 'CRM note lacks the request line');
    const d = dialerPayload(r);
    assert(d.source === 'Website - Policy Review' && d.leadIntent === 'policy-review', `dialer ${d.source} ${d.leadIntent}`);
    await ctx.close();
  });
}
await check('an ordinary Male/Female click after a review click drops the intent', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(srv.base + ARTICLE);
  await page.click('.gp--article-aside [data-pr-link]'); await page.waitForURL(/\/free-quote\//);
  await page.goto(srv.base + ARTICLE);
  await page.click('.gp--article-aside [data-gp-gender="male"]'); await page.waitForURL(/\/free-quote\//);
  assert(!(await page.isVisible('[data-qf-policy-review]')), 'review note shown on an ordinary quote');
  await ctx.close();
});
await browser.close(); await srv.close();
console.log(results.join('\n'));
if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
