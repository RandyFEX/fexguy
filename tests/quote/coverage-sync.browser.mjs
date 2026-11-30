// CRM coverage synchronization V1.0 (Randy, November 2026) in a real browser,
// on the production handlers with a fake Agent CRM and TEST-ONLY made-up rate
// tables, on /get-rates/ and /free-quote/: the $5,000 start reaches the
// contact upsert as $5,000 with its own premium; later coverage changes
// update only coverage_amount and monthly_premium on the same contact
// (debounced; rapid changes end on the last selection); owner test mode
// (/test/) sends nothing to Agent CRM.
// Run after a build: node tests/quote/coverage-sync.browser.mjs
import { createRequire } from 'node:module';
import { startFunnelServer, OWNER_TEST_PASSWORD } from './funnel-server.mjs';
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
const srv = await startFunnelServer({ production: true, ownerTest: true, datasets });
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
const fieldsOf = (body) => Object.fromEntries((body?.customFields ?? []).map((f) => [f.key, f.field_value]));
let ip = 70;

async function toRates({ funnel, owner = false, phone }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-real-ip': `198.51.100.${ip++}` } });
  const page = await ctx.newPage();
  if (owner) {
    await page.goto(`${srv.base}/test/`);
    await page.fill('input[name="password"]', OWNER_TEST_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForSelector('a[href="/get-rates/"]');
  }
  await page.goto(`${srv.base}/${funnel}/`);
  await page.waitForSelector('[data-step="1"]:not([hidden])');
  for (const s of ['[data-pick="gender"][data-value="female"]', '[data-pick="age"][data-value="70"]', '[data-pick="tobacco"][data-value="no"]']) await page.click(s);
  await page.selectOption('[data-qf-state]', 'Texas');
  await page.waitForSelector('[data-step="6"]:not([hidden])');
  await page.waitForTimeout(300);
  await page.fill('#qf-first', 'Pat Coverage'); await page.fill('#qf-last', 'Tester');
  await page.fill('#qf-phone', phone); await page.fill('#qf-email', 'pat@example.com');
  await page.click('[data-qf-submit]');
  await page.waitForSelector('[data-qf-card="lowest-preferred"] [data-qf-apply-q]:not([disabled])', { timeout: 10000, state: 'attached' });
  await page.keyboard.press('Escape');
  return { ctx, page };
}
const pick = (page, value) => page.click(`.qf-adjust label:has(input[name="coverage"][value="${value}"])`);
// The lowest premium the page itself shows for the current selection.
const shownLowest = (page) => page.$$eval('[data-qf-card]', (els) => els.map((e) => e.querySelector('.qf-card__price')?.textContent ?? '').map((t) => t.replace(/[^0-9.]/g, '')).filter(Boolean).map(Number).sort((a, b) => a - b)[0]);

for (const [funnel, phone] of [['get-rates', '214-867-5361'], ['free-quote', '214-867-5362']]) {
  await check(`/${funnel}/ production: $5,000 start in the upsert; $15,000, $20,000 and back to $10,000 update the same contact; rapid changes end on the last one`, async () => {
    const from = srv.crm.calls.length;
    const { ctx, page } = await toRates({ funnel, phone });
    const mine = () => srv.crm.calls.slice(from);
    const up = mine().filter((c) => c.url.endsWith('/contacts/upsert'));
    assert(up.length === 1, `one upsert (${up.length})`);
    const f0 = fieldsOf(up[0].body);
    assert(f0.coverage_amount === '5000', `initial coverage_amount ${f0.coverage_amount}`);
    await page.waitForTimeout(800);
    const p5 = await shownLowest(page);
    assert(Number(f0.monthly_premium) === p5, `initial monthly_premium ${f0.monthly_premium} vs shown ${p5}`);
    const contact = up[0].url && mine().find((c) => c.method === 'PUT')?.url;
    const tagsBefore = mine().filter((c) => /\/tags$/.test(c.url)).length;
    const covPuts = () => mine().filter((c) => c.method === 'PUT' && 'coverage_amount' in fieldsOf(c.body) && !c.url.endsWith('/upsert'));
    await page.waitForTimeout(2200);
    assert(covPuts().length === 0, 'the first render sends no update');
    for (const cov of [15000, 20000, 10000]) {
      const n = covPuts().length;
      await pick(page, cov);
      await page.waitForTimeout(2600);
      const last = covPuts().at(-1);
      assert(covPuts().length === n + 1, `one update for $${cov} (${covPuts().length - n})`);
      const f = fieldsOf(last.body);
      const shown = await shownLowest(page);
      assert(f.coverage_amount === String(cov) && Number(f.monthly_premium) === shown, `$${cov}: ${JSON.stringify(f)} vs shown ${shown}`);
      assert(Object.keys(last.body).join() === 'customFields', 'only the custom fields');
      assert(last.url === contact, `same contact (${last.url})`);
    }
    // Rapid changes: only the final selection is sent.
    const n = covPuts().length;
    for (const cov of [25000, 5000, 15000, 20000]) {
      await pick(page, cov);
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(3000);
    const rapid = covPuts().slice(n);
    assert(rapid.length >= 1 && fieldsOf(rapid.at(-1).body).coverage_amount === '20000', `final value after rapid changes: ${rapid.map((c) => fieldsOf(c.body).coverage_amount)}`);
    assert(mine().filter((c) => /\/tags$/.test(c.url)).length === tagsBefore, 'no new tags');
    assert(mine().filter((c) => c.url.endsWith('/contacts/upsert')).length === 1, 'no new contact');
    await ctx.close();
    return `${covPuts().length} coverage updates, ${rapid.length} for the rapid burst`;
  });

  await check(`/${funnel}/ owner test mode (/test/): coverage changes send nothing to Agent CRM`, async () => {
    const from = srv.crm.calls.length;
    const { ctx, page } = await toRates({ funnel, owner: true, phone: phone.replace(/.$/, '9') });
    for (const cov of [15000, 20000]) {
      await pick(page, cov);
      await page.waitForTimeout(2600);
    }
    assert(srv.crm.calls.length === from, `${srv.crm.calls.length - from} Agent CRM requests`);
    await ctx.close();
  });
}

await browser.close();
await srv.close();
console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
