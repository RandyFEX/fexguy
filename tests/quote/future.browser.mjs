// Future Follow-Up Request V2.0 (Randy, December 2026) browser test for /future/: the fourteen buttons (1-7 DAYS,
// 1-7 WEEKS) visible on desktop (two rows of seven) and phones (4 + 3 centered per group), labels on one line, days
// and weeks in their own colors, one click selects (one at a time, no default); the arrow at STEP 1 only once every
// field is valid AND an interval is chosen, then at TEXT ME during the 5-second window; the request is saved once with
// the follow-up and the /future/ consent, reaches the fake Dialer as "Website - Future Follow-Up" with the follow-up
// date, and the confirmation shows that date. Built site + real handlers (preview test mode; only TEST names go to the
// fake dialer; nothing leaves the machine). Run after a build: node tests/quote/future.browser.mjs (screenshots: OUT=<dir>)
import { createRequire } from 'node:module';
import { startFunnelServer } from './funnel-server.mjs';
import { followUpFor } from '../../server/quote/followup.js';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const srv = await startFunnelServer({ dialer: true });
const OUT = process.env.OUT ?? '';
const browser = await chromium.launch();
const results = [];
const check = async (name, fn) => { try { await fn(); results.push(`PASS  ${name}`); } catch (e) { results.push(`FAIL  ${name}: ${String(e.message).split('\n')[0]}`); } };
const assert = (c, m) => { if (!c) throw new Error(m); };
const evidence = async () => (await (await fetch(`${srv.base}/__evidence/`)).json());
const dialerCalls = () => srv.crm.calls.filter((c) => c.url.startsWith('https://dialer.test/'));

for (const [label, opts, pick, phone, check2] of [
  ['desktop', { viewport: { width: 1280, height: 900 } }, 'w2', '972-867-5312', false],
  ['phone', { ...devices['iPhone 13'] }, 'd3', '214-867-5308', true],
  ['small phone', { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }, 'w7', '214-867-5309', false],
]) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  await check(`${label}: layout`, async () => {
    await page.goto(`${srv.base}/future/`);
    assert((await page.textContent('h1')) === "Let's Connect at a Better Time", 'heading');
    const btns = await page.$$eval('[data-fu-pick]', (els) => els.map((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { t: e.textContent, x: r.x, y: r.y, w: r.width, h: r.height, bg: cs.backgroundColor, one: e.scrollWidth <= e.clientWidth + 1 && r.height < 60, vis: r.width > 0 && r.bottom <= innerHeight * 3 }; }));
    assert(btns.length === 14 && btns.map((b) => b.t).join(',') === '1 DAY,2 DAYS,3 DAYS,4 DAYS,5 DAYS,6 DAYS,7 DAYS,1 WEEK,2 WEEKS,3 WEEKS,4 WEEKS,5 WEEKS,6 WEEKS,7 WEEKS', 'labels');
    assert(btns.every((b) => b.one && b.vis), `a label wraps or is hidden: ${btns.filter((b) => !b.one).map((b) => b.t)}`);
    assert(btns.slice(0, 7).every((b) => b.bg === 'rgb(212, 223, 213)') && btns.slice(7).every((b) => b.bg === 'rgb(234, 221, 196)'), 'day/week colors');
    assert(new Set(btns.map((b) => Math.round(b.w))).size === 1 && new Set(btns.map((b) => Math.round(b.h))).size === 1, 'equal button sizes');
    const rows = [...new Set(btns.map((b) => Math.round(b.y)))].length;
    if (label === 'desktop') assert(rows === 2, `${rows} rows on desktop`);
    else {
      assert(rows === 4, `${rows} rows on a phone`);
      const fs = await page.$eval('.fu', (e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; });
      for (const g of [btns.slice(4, 7), btns.slice(11, 14)]) { const l = g[0].x - fs[0], r = fs[1] - (g[2].x + g[2].w); assert(Math.abs(l - r) < 2, `row of 3 not centered (${l}, ${r})`); }
      assert(btns.every((b) => b.h >= 44), 'touch targets');
    }
    if (OUT) await page.locator('.fu-main').screenshot({ path: `${OUT}/future-${label.replace(' ', '-')}.png` });
  });
  await check(`${label}: selection, arrows, save, Dialer delivery`, async () => {
    assert((await page.$$('[data-fu-pick][aria-pressed="true"]')).length === 0, 'no default selection');
    await page.fill('#cr-first', 'TEST Future'); await page.fill('#cr-last', 'Tester');
    await page.fill('#cr-email', 'test@example.com'); await page.fill('#cr-phone', phone);
    assert((await page.getAttribute('[data-cr-cgroup]', 'data-arrow')) !== 'cta', 'arrow before an interval is chosen');
    await page.click('[data-fu-pick="d1"]');
    await page.click(`[data-fu-pick="${pick}"]`);
    const pressed = await page.$$eval('[data-fu-pick][aria-pressed="true"]', (e) => e.map((x) => [x.dataset.fuPick, getComputedStyle(x).backgroundColor, getComputedStyle(x).color]));
    assert(pressed.length === 1 && pressed[0][0] === pick && pressed[0][1] === 'rgb(23, 63, 53)' && pressed[0][2] === 'rgb(255, 255, 255)', `selection ${JSON.stringify(pressed)}`);
    assert((await page.getAttribute('[data-cr-cgroup]', 'data-arrow')) === 'cta', 'arrow at STEP 1 once valid');
    assert((await page.$eval('[data-cr-submit]', (b) => getComputedStyle(b).backgroundColor)) === (await page.$eval('label[for="cr-sms"]', (b) => getComputedStyle(b).backgroundColor)), 'STEP 1 orange like STEP 2');
    const before = (await evidence()).length, calls0 = dialerCalls().length;
    await page.click('[data-cr-submit]');
    await page.waitForFunction(() => document.querySelector('[data-cr-cgroup]')?.getAttribute('data-arrow') === 'sms', null, { timeout: 5000 });
    if (check2) await page.check('#cr-sms');
    await page.waitForSelector('[data-cr-done]:not([hidden])', { timeout: 9000 });
    await page.waitForTimeout(500);
    const recs = await evidence();
    assert(recs.length === before + 1, `${recs.length - before} records`);
    const rec = recs.find((r) => r.followUp && String(r.phone).endsWith(phone.slice(-4)));
    const want = followUpFor(pick, Date.parse(rec.submittedAt));
    assert(rec.followUp.date === want.date && rec.followUp.at === want.at && rec.followUp.requestedBy === 'prospect', `follow-up ${JSON.stringify(rec.followUp)}`);
    assert(rec.consent.version === 'ff-future-consent-v1-2026-12' && rec.consent.text.startsWith('By clicking "Request Follow-Up,"') && rec.consent.sms.given === check2 && rec.entryUrl === 'https://funeralfunds.com/future/' && rec.client?.ip, 'consent evidence');
    const done = await page.innerText('[data-cr-done]');
    assert(done.includes(`Randy will follow up with you on ${want.dateLabel}.`), done);
    const p = dialerCalls().slice(calls0).find((c) => c.url.endsWith('/intake'))?.body;
    assert(p?.source === 'Website - Future Follow-Up' && p.followUp?.at === want.at && p.followUp?.label && p.contactRequest?.startsWith('PROSPECT-REQUESTED FUTURE FOLLOW-UP') && p.pageUrl === 'https://funeralfunds.com/future/' && p.consentCalls === true && p.consentSms === check2 && p.test === true, `payload ${JSON.stringify(p)?.slice(0, 300)}`);
    if (OUT) await page.locator('.fu-main').screenshot({ path: `${OUT}/future-done-${label.replace(' ', '-')}.png` });
  });
  await ctx.close();
}
await browser.close(); await srv.close();
console.log(results.join('\n'));
if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
