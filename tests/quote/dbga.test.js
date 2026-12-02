// DBGA CRM inbound lead delivery (Randy, November 2026) against mocked DBGA and GoHighLevel APIs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DBGA_GENDER, DBGA_STATE, DBGA_URL, dbgaFields, postToDbga } from '../../server/quote/dbga.js';
import { ghlLeadDelivery } from '../../server/quote/crm.js';

const ENV = { DBGA_API_USER: 'user-x', DBGA_API_KEY: 'key-y' };
const record = {
  leadId: 'l-1', givenName: 'Mary', lastName: 'Smith', firstName: 'Mary Smith', email: 'mary@example.com', phone: '+12148675309', state: 'Missouri',
  submittedAt: '2026-12-01T15:00:00.000Z', funnel: 'get-rates', entryUrl: 'https://funeralfunds.com/get-rates/',
  quoteAtSubmission: { age: 70, gender: 'female', tobacco: false, coverage: 5000 },
  consent: { given: true, method: 'button-submission', at: '2026-12-01T15:00:00.000Z', version: 'v5' }, source: { utmSource: 'facebook' },
};
const rates = [{ status: 'ok', monthlyPremium: '21.00', coverage: 5000, carriers: [{ carrier: 'Mutual of Omaha' }] }, { status: 'ok', monthlyPremium: '22.96', coverage: 5000, carriers: [{ carrier: 'Transamerica' }] }];

test('field mapping: documented ids, no tobacco id, no carrier/product, no DOB/ZIP/face amount', () => {
  const f = dbgaFields(record, rates);
  assert.equal(DBGA_STATE.MO, 25); assert.equal(DBGA_STATE.MS, 26); assert.equal(DBGA_STATE.TX, 44); assert.equal(DBGA_STATE.PR, 52);
  assert.deepEqual([DBGA_GENDER.female, DBGA_GENDER.male], [30, 35]);
  assert.deepEqual([f.first_name, f.last_name, f.email, f.mobile, f.state, f.gender, f.policy_type], ['Mary', 'Smith', 'mary@example.com', '2148675309', '25', '30', '570']);
  for (const k of ['tobacco', 'carrier', 'carrier_id', 'product', 'product_id', 'date_of_birth', 'zip', 'face_amount']) assert.ok(!(k in f), k);
  assert.equal(f.website_name, 'Funeral Funds Facebook Quote - https://funeralfunds.com/get-rates/');
  assert.match(f.sticky_note, /Tobacco last 12 mo: No/);
  assert.match(f.sticky_note, /Mutual of Omaha \$21\.00\/mo; Transamerica \$22\.96\/mo/);
  assert.match(f.sticky_note, /not a selection/);
  assert.match(f.sticky_note, /Age 70/);
});

test('request: URL-encoded POST with credentials as body fields; responses classified', async () => {
  let sent;
  const ok = await postToDbga(ENV, { first_name: 'A' }, async (url, init) => { sent = { url, init }; return Response.json({ success: 'abc123def Lead UID abc123def' }); });
  assert.equal(sent.url, DBGA_URL);
  assert.equal(sent.init.headers['content-type'], 'application/x-www-form-urlencoded');
  const body = new URLSearchParams(String(sent.init.body));
  assert.deepEqual([body.get('api_user'), body.get('api_key'), body.get('first_name')], ['user-x', 'key-y', 'A']);
  assert.equal(ok.status, 'delivered'); assert.equal(ok.uid, 'abc123def');
  assert.equal((await postToDbga(ENV, {}, async () => Response.json({ error: 'Unable to insert lead, required lead fields are missing: email' }))).status, 'rejected');
  assert.equal((await postToDbga(ENV, {}, async () => { throw new Error('reset'); })).status, 'ambiguous');
  assert.equal((await postToDbga(ENV, {}, async () => new Response('oops', { status: 502 }))).status, 'ambiguous');
  assert.equal((await postToDbga({}, {}, async () => assert.fail('no call'))).status, 'not-configured');
  assert.ok(!JSON.stringify(ok).includes('key-y'), 'credentials never returned');
});

test('GoHighLevel cutover switch', () => {
  assert.equal(ghlLeadDelivery({}), true);
  assert.equal(ghlLeadDelivery({ GHL_LEAD_DELIVERY: 'on' }), true);
  assert.equal(ghlLeadDelivery({ GHL_LEAD_DELIVERY: 'OFF' }), false);
});

test('sticky_note stays within DBGA\'s 250-character limit (DBGA rejected longer notes with HTTP 400)', () => {
  const many = [...rates, { status: 'ok', monthlyPremium: '123.45', coverage: 5000, carriers: [{ carrier: 'Aetna' }] }, { status: 'ok', monthlyPremium: '99.99', coverage: 5000, carriers: [{ carrier: 'A very long insurance company name for testing' }] }];
  for (const rs of [rates, many, []]) assert.ok(dbgaFields(record, rs).sticky_note.length <= 250);
  const f = dbgaFields(record, rates);
  assert.match(f.sticky_note, /Tobacco last 12 mo: No\./);
  assert.match(f.sticky_note, /not a selection/);
});

import { DBGA_RECOVERY_LEADS, recoverDbgaLeads } from '../../server/quote/test-page.js';

test('temporary recovery: only the 4 listed rejected leads, each once, nothing else', async () => {
  const leads = new Map();
  for (const id of DBGA_RECOVERY_LEADS) leads.set(id, { leadId: id, firstName: 'Pat Doe', phone: '5555550100', state: 'Texas', funnel: 'get-rates', submittedAt: '2026-12-01T21:11:01.796Z', quoteAtSubmission: { age: 70, gender: 'male', tobacco: false, coverage: 5000 }, dbga: { status: 'rejected', http: 400 } });
  leads.get(DBGA_RECOVERY_LEADS[3]).dbga = { status: 'delivered', uid: 'ALREADY1' };
  leads.set('other', { leadId: 'other', dbga: { status: 'rejected' } });
  const flags = new Set();
  const store = {
    getLead: async (id) => structuredClone(leads.get(id) ?? null),
    putLead: async (id, r) => { leads.set(id, r); },
    event: async () => {},
    once: async (id, what) => (flags.has(id + what) ? false : (flags.add(id + what), true)),
  };
  const sent = [];
  const fetchImpl = async (_u, init) => { sent.push(Object.fromEntries(init.body)); return new Response(JSON.stringify({ success: `Lead inserted. Lead UID: UID${sent.length}abc` }), { status: 200 }); };
  const env = { DBGA_API_USER: 'u', DBGA_API_KEY: 'k' };
  const out = await recoverDbgaLeads(env, { store, rates: async () => [] }, fetchImpl, '2026-12-02T15:00:00.000Z');
  assert.equal(sent.length, 3);
  assert.ok(sent.every((f) => f.sticky_note.length <= 250));
  assert.deepEqual(out.map((r) => r.status), ['delivered', 'delivered', 'delivered', 'skipped: already delivered']);
  assert.equal(leads.get(DBGA_RECOVERY_LEADS[0]).dbga.recovery, true);
  assert.equal(leads.get(DBGA_RECOVERY_LEADS[0]).dbga.previous.status, 'rejected');
  assert.equal(leads.get('other').dbga.status, 'rejected');
  const again = await recoverDbgaLeads(env, { store, rates: async () => [] }, fetchImpl, '2026-12-02T15:01:00.000Z');
  assert.equal(sent.length, 3);
  assert.ok(again.every((r) => r.status.startsWith('skipped')));
});
