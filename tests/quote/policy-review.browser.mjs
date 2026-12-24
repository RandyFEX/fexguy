// Policy Review CTA (V1.0-V1.5) and Contact Randy form V1.2 browser test. The policy review ad under the article's
// Get Pricing module opens the About page's REACH OUT TO RANDY form with the policy-review intent and the article;
// the form saves the lead at STEP 1, the arrow moves to the TEXT ME box for the 5-second window, a check records the
// SMS consent on the same lead, and the lead reaches a fake Funeral Funds Dialer as "Website - Policy Review"; a
// direct About page visit is "Website - Contact Randy". Built site + real handlers (preview test mode; only TEST names
// go to the fake dialer; nothing leaves the machine). Run after a build: node tests/quote/policy-review.browser.mjs
// (screenshots: OUT=<dir>)
import { createRequire } from 'node:module';
import { startFunnelServer } from './funnel-server.mjs';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const srv = await startFunnelServer({ dialer: true });
const OUT = process.env.OUT ?? '';
const ARTICLE = '/burial-insurance/cancer/';
const browser = await chromium.launch();
const results = [];
const check = async (name, fn) => { try { await fn(); results.push(`PASS  ${name}`); } catch (e) { results.push(`FAIL  ${name}: ${String(e.message).split('\n')[0]}`); } };
const assert = (c, m) => { if (!c) throw new Error(m); };
const evidence = async () => (await (await fetch(`${srv.base}/__evidence/`)).json());
const dialerCalls = () => srv.crm.calls.filter((c) => c.url.startsWith('https://dialer.test/'));

async function fill(page, phone) {
  await page.fill('#cr-first', 'TEST Review'); await page.fill('#cr-last', 'Tester');
  await page.fill('#cr-email', 'test@example.com'); await page.fill('#cr-phone', phone);
}
async function waitRecord(before, phone) {
  const last4 = phone.replace(/\D/g, '').slice(-4);
  let recs = [];
  for (let i = 0; i < 60 && recs.length <= before; i++) { await new Promise((r) => setTimeout(r, 200)); recs = await evidence(); }
  return recs.find((r) => r.funnel === 'contact' && String(r.phone).endsWith(last4));
}

for (const [label, opts, sel, phone, check2] of [
  ['desktop', { viewport: { width: 1280, height: 900 } }, '.gp--article-aside [data-pr-link]', '972-867-5311', true],
  ['phone', { ...devices['iPhone 13'] }, '.gp--inline [data-pr-link]', '214-867-5307', false],
]) {
  await check(`${label}: the ad opens the About page form in view; STEP 1 saves one lead; ${check2 ? 'checking TEXT ME records SMS consent' : 'the 5-second window ends without SMS consent'}; the dialer gets "Website - Policy Review" with the article`, async () => {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    await page.goto(srv.base + ARTICLE);
    const box = page.locator(sel).locator('xpath=ancestor::*[@data-get-prices][1]');
    await page.addStyleTag({ content: '.gp--article-aside{position:static!important;max-height:none!important;overflow:visible!important}' });
    await box.scrollIntoViewIfNeeded();
    const text = (await box.innerText()).replace(/\s+/g, ' ');
    for (const t of ['Already Have Burial Insurance?', 'Save Up to', '50%', 'On Your Premium', 'SCHEDULE A FREE POLICY REVIEW', 'Potential savings vary by policy and eligibility.']) assert(text.includes(t), `missing "${t}"`);
    await page.click(sel);
    await page.waitForURL(/\/about\//);
    await page.waitForTimeout(400);
    assert(!/entry=|origin=/.test(page.url()), `parameters left in ${page.url()}`);
    const r = await page.locator('[data-contact-randy]').boundingBox();
    assert(r && r.y < (opts.viewport?.height ?? 664) && r.y + 40 > 0, `form not in view (y ${r?.y})`);
    if (OUT) await page.locator('[data-contact-randy]').screenshot({ path: `${OUT}/contact-${label}.png` });
    await fill(page, phone);
    assert((await page.getAttribute('[data-cr-cgroup]', 'data-arrow')) === 'cta', 'no arrow at STEP 1 once the fields are valid');
    const before = (await evidence()).length;
    const calls0 = dialerCalls().length;
    await page.click('[data-cr-submit]');
    await page.waitForFunction(() => document.querySelector('[data-cr-cgroup]')?.getAttribute('data-arrow') === 'sms', null, { timeout: 5000 });
    if (OUT && label === 'desktop') await page.locator('[data-contact-randy]').screenshot({ path: `${OUT}/contact-step2-${label}.png` });
    const rec0 = await waitRecord(before, phone);
    assert(rec0?.funnel === 'contact' && rec0.source?.leadIntent === 'policy-review' && rec0.source?.originUrl?.endsWith(ARTICLE), `record ${JSON.stringify(rec0?.source)}`);
    assert(rec0.consent?.sms?.given === false, 'SMS consent before the box');
    if (check2) await page.check('#cr-sms');
    await page.waitForSelector('[data-cr-done]:not([hidden])', { timeout: 9000 });
    const done = await page.innerText('[data-cr-done]');
    assert(done.includes('Thank you! Randy will contact you shortly.') && done.includes('888-862-9456'), done);
    if (OUT) await page.locator('[data-contact-randy]').screenshot({ path: `${OUT}/contact-done-${label}.png` });
    await page.waitForTimeout(500);
    const recs = await evidence();
    assert(recs.length === before + 1, `${recs.length - before} records (expected 1)`);
    const rec = recs.find((x) => x.leadId === rec0.leadId);
    assert(rec.consent.sms.given === check2, `SMS consent ${rec.consent.sms.given}`);
    const intake = dialerCalls().slice(calls0).filter((c) => c.url.endsWith('/intake'));
    assert(intake.length === 1, `${intake.length} dialer intake posts`);
    const p = intake[0].body;
    assert(p.source === 'Website - Policy Review' && p.leadIntent === 'policy-review' && p.originArticle?.endsWith(ARTICLE) && p.contactRequest?.startsWith('REQUEST: FREE POLICY REVIEW'), `payload ${p.source} ${p.originArticle}`);
    assert(p.consentSms === check2 && p.consentCalls === true && p.websiteLeadId === rec.leadId, `consent ${p.consentSms}`);
    await ctx.close();
  });
}
await check('a direct About page visit is a general contact request: "Website - Contact Randy"', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(srv.base + '/about/');
  const before = (await evidence()).length;
  const calls0 = dialerCalls().length;
  await fill(page, '469-867-5309');
  await page.check('#cr-sms');
  await page.click('[data-cr-submit]');
  await page.waitForSelector('[data-cr-done]:not([hidden])', { timeout: 5000 });
  const rec = await waitRecord(before, '469-867-5309');
  assert(rec.contactRequest === 'general' && !rec.source?.leadIntent && rec.consent.sms.given === true, JSON.stringify(rec.source));
  const p = dialerCalls().slice(calls0).find((c) => c.url.endsWith('/intake'))?.body;
  assert(p?.source === 'Website - Contact Randy' && p.contactRequest?.startsWith('General contact request') && p.pageUrl === 'https://funeralfunds.com/about/', `payload ${p?.source}`);
  await ctx.close();
});
await check('an ordinary Male/Female click after a review click opens the quote funnel without the review note', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(srv.base + ARTICLE);
  await page.click('.gp--article-aside [data-gp-gender="male"]'); await page.waitForURL(/\/free-quote\//);
  assert(!(await page.isVisible('[data-qf-policy-review]')), 'review note shown on an ordinary quote');
  await ctx.close();
});
await browser.close(); await srv.close();
console.log(results.join('\n'));
if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
