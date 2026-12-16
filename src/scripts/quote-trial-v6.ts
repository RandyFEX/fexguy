// Funeral Funds Live Connect V6.1 (Randy, December 2026): production (approved December 2026), loaded from
// quote-funnel.ts on /get-rates/ and /free-quote/. Real premiums from the existing pricing API for $25,000 down to $5,000, shown as anonymous
// Company 1-13 (each carrier keeps its number), three health questions (kept only in this tab's sessionStorage; never
// sent to analytics, ad platforms, URLs or logs), then the real Live Connect presence check: an available agent gets the
// existing browser call (createLiveCall), otherwise click-to-call 888-656-4648. No access code.

import { jsonHeaders } from '@/scripts/quote-funnel';
import { createLiveCall, livePresence, injectStyles } from '@/scripts/live-connect';

type Quote = { age: number; gender: string; tobacco: unknown };
type Row = { name: string; price: number; coverage: number };
// One identity per product (a carrier can have two plans, e.g. Aetna Preferred and Standard). The two cards are always
// these engine products; the comparison rows name the same products by carrier and plan (rate class after a comma dropped).
const CARD_KEY: Record<string, string> = { 'Aetna': 'Aetna|Preferred', 'Mutual of Omaha': 'Mutual of Omaha|Living Promise Level', 'Transamerica': 'Transamerica|FE Express Solution', 'Gerber Life': 'Gerber Life|Guaranteed Issue' };

const COVERAGES = [25000, 20000, 15000, 10000, 5000];
const SHOW_MS = 1000;
const STEP_MS = 700;
const HEALTH_KEY = 'ff:v61-health';

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pricesFor(q: Quote, coverage: number): Promise<Row[] | null> {
  const body = JSON.stringify({ age: q.age, gender: q.gender, tobacco: q.tobacco, coverage });
  for (const pause of [0, 1000, 2500]) {
    if (pause) await wait(pause);
    try {
      const r = await fetch('/api/price-explorer/', { method: 'POST', headers: jsonHeaders(), body, credentials: 'same-origin', cache: 'no-store' });
      if (r.status >= 400 && r.status < 500) return null;
      if (!r.ok) continue;
      const j = (await r.json()) as Record<string, any>;
      const rows: Row[] = [];
      for (const c of j.categories ?? []) {
        if (c.status !== 'ok') continue;
        const car = (c.carriers ?? []).find(Boolean);
        const carrier = String(car?.carrier ?? '');
        rows.push({ name: CARD_KEY[carrier] ?? `${carrier}|${car?.plan ?? c.label ?? ''}`, price: Number(c.monthlyPremium ?? c.premium), coverage: Number(c.coverage ?? coverage) });
      }
      for (const x of j.comparison ?? []) rows.push({ name: `${x.name || x.carrier || ''}|${x.label || String(x.classification ?? '').split(',')[0]}`, price: Number(x.monthlyPremium), coverage: Number(x.coverage ?? coverage) });
      // Every product keeps its Company number; only a real premium for exactly this coverage is shown, anything else
      // (e.g. Colonial Penn's whole units buying a different amount) shows "Not available".
      return rows.filter((x) => x.name !== '|').map((x) => (Number.isFinite(x.price) && x.price > 0 && x.coverage === coverage ? x : { ...x, price: 0 }));
    } catch { /* retried */ }
  }
  return null;
}

let running = false;

export function startLiveV61(results: HTMLElement, quote: Quote) {
  const found = results.querySelector<HTMLElement>('[data-v61-root]');
  if (!found || running) return;
  const root: HTMLElement = found;
  running = true;
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  results.dataset.v61 = '';
  results.dataset.gate = 'calc';
  root.hidden = false;
  const calc = $('[data-v61-calc]');
  const health = $('[data-v61-health]');
  const ready = $('[data-v61-ready]');
  const steps = [...root.querySelectorAll<HTMLElement>('[data-v61-step]')];
  const preview = $('[data-v61-preview]');
  const cov = $('[data-v61-cov]');
  const list = $('[data-v61-list]');
  const err = $('[data-v61-error]');
  calc.hidden = false; health.hidden = true; ready.hidden = true;
  root.scrollIntoView({ block: 'start', behavior: 'smooth' });

  const setStep = (i: number, state: 'active' | 'done') => { steps[i].dataset.state = state; };

  async function run() {
    err.hidden = true;
    steps.forEach((s) => (s.dataset.state = 'waiting'));
    preview.hidden = true;
    setStep(0, 'active');
    const [all] = await Promise.all([Promise.all(COVERAGES.map((c) => pricesFor(quote, c))), wait(STEP_MS)]);
    if (all.some((x) => x === null)) { steps[0].dataset.state = 'waiting'; err.hidden = false; return; }
    const byCov = all as Row[][];
    // Company numbers: ascending $25,000 premium, then any carrier without a $25,000 rate (by name). Stable for every coverage.
    const names: string[] = [];
    for (const r of byCov[0].filter((x) => x.price > 0).sort((a, b) => a.price - b.price)) if (!names.includes(r.name)) names.push(r.name);
    const rest = new Set<string>();
    byCov.forEach((rows) => rows.forEach((r) => { if (!names.includes(r.name)) rest.add(r.name); }));
    names.push(...[...rest].sort());
    setStep(0, 'done');
    setStep(1, 'active');
    await wait(STEP_MS);
    setStep(1, 'done');
    for (let i = 0; i < COVERAGES.length; i++) {
      setStep(i + 2, 'active');
      const price = new Map(byCov[i].filter((r) => r.price > 0).map((r) => [r.name, r.price]));
      cov.textContent = `$${COVERAGES[i].toLocaleString('en-US')} Coverage`;
      list.replaceChildren(...names.map((n, k) => {
        const li = document.createElement('li');
        const p = price.get(n);
        // The three lowest $25,000 rates (Company 1-3) stay green on every coverage; the rest are rose. No rate: plain.
        if (p) li.className = k < 3 ? 'v61-low' : 'v61-high';
        li.innerHTML = `<span>Company ${k + 1}:</span>${p ? `<b>${money(p)}/mo</b>` : '<span class="na">Not available</span>'}`;
        return li;
      }));
      preview.hidden = false;
      await wait(SHOW_MS);
      setStep(i + 2, 'done');
    }
    showHealth();
  }
  $('[data-v61-retry]').onclick = () => void run();

  const answers: Record<string, string> = {};
  function showHealth() {
    calc.hidden = true;
    health.hidden = false;
    root.scrollIntoView({ block: 'start', behavior: 'smooth' });
    $('#v61-health-h').focus({ preventScroll: true });
    root.querySelectorAll<HTMLElement>('[data-v61-q]').forEach((fs) => {
      fs.querySelectorAll<HTMLButtonElement>('[data-v61-answer]').forEach((b) => {
        b.onclick = () => {
          fs.querySelectorAll('[data-v61-answer]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
          answers[`q${fs.dataset.v61Q}`] = b.dataset.v61Answer!;
          try { sessionStorage.setItem(HEALTH_KEY, JSON.stringify(answers)); } catch { /* private mode */ }
          if (Object.keys(answers).length === 3) void showReady();
        };
      });
    });
  }

  injectStyles();
  const call = createLiveCall({ poll: () => ({}) });
  const on = $('[data-v61-on]');
  const off = $('[data-v61-off]');
  const connect = $<HTMLButtonElement>('[data-v61-connect]');
  const state = (s: 'available' | 'unavailable') => { on.hidden = s !== 'available'; off.hidden = s === 'available'; };
  let shown = false;
  async function showReady() {
    if (shown) return;
    shown = true;
    const s = await Promise.race([livePresence(), wait(8000).then(() => 'unavailable' as const)]);
    state(s);
    health.hidden = true;
    ready.hidden = false;
    root.scrollIntoView({ block: 'start', behavior: 'smooth' });
    $('#v61-ready-h').focus({ preventScroll: true });
  }
  connect.addEventListener('click', async () => {
    if (call.phase() !== 'idle' && !['declined', 'unanswered', 'failed', 'ended', 'mic-denied'].includes(call.phase())) return;
    // Checked again on the click: only a logged-in, available agent gets the call.
    connect.disabled = true;
    const s = await Promise.race([livePresence(), wait(8000).then(() => 'unavailable' as const)]);
    connect.disabled = false;
    if (s !== 'available') { state('unavailable'); return; }
    void call.talkNow();
  });

  void run();
}
