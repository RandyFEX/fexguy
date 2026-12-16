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
/** "Checking 13 insurance companies" runs at least this long so the logos can be seen (Randy: 7 seconds). */
const CHECK_MS = 7000;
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
      // Every product keeps its Company number. A premium buying at least this coverage is shown (Colonial Penn: the
      // fewest whole units reaching it, Randy); a product that can't reach it (age or plan limits) shows "Not available".
      return rows.filter((x) => x.name !== '|').map((x) => (Number.isFinite(x.price) && x.price > 0 && x.coverage >= coverage ? x : { ...x, price: 0 }));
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
  const compare = $('[data-v61-compare]');
  const logoImgs = [...root.querySelectorAll<HTMLImageElement>('[data-v61-logos] img')];
  let logoTimer = 0;
  // Logos rotate (up to 4 at once on phones' width, 5 on wider screens) while the rates are calculated.
  function logosOn(on: boolean) {
    window.clearInterval(logoTimer);
    logoImgs.forEach((img) => { img.hidden = true; img.classList.remove('is-in'); img.style.order = ''; });
    if (!on) return;
    let next = 0;
    const shown: HTMLImageElement[] = [];
    const tick = () => {
      if (shown.length >= (window.innerWidth < 640 ? 4 : 5)) { const old = shown.shift()!; old.hidden = true; old.classList.remove('is-in'); }
      const img = logoImgs[next % logoImgs.length];
      next += 1;
      img.style.order = String(next);
      img.hidden = false;
      img.classList.remove('is-in');
      void img.offsetWidth;
      img.classList.add('is-in');
      shown.push(img);
    };
    tick();
    logoTimer = window.setInterval(tick, 420);
  }
  /** "Yes, Compare All 65" (green) continues; No (red) shows the phone line and waits there until they tap Yes. */
  const askCompare = () => new Promise<void>((resolve) => {
    compare.hidden = false;
    const noLine = compare.querySelector<HTMLElement>('[data-v61-compare-no]')!;
    compare.querySelectorAll<HTMLButtonElement>('[data-v61-compare-answer]').forEach((b) => {
      b.onclick = () => {
        compare.querySelectorAll('[data-v61-compare-answer]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        const yes = b.dataset.v61CompareAnswer === 'yes';
        noLine.hidden = yes;
        if (!yes) return;
        compare.querySelectorAll<HTMLButtonElement>('button').forEach((x) => (x.disabled = true));
        window.setTimeout(() => { compare.hidden = true; resolve(); }, 600);
      };
    });
  });
  calc.hidden = false; health.hidden = true; ready.hidden = true;
  root.scrollIntoView({ block: 'start', behavior: 'smooth' });

  const setStep = (i: number, state: 'active' | 'done') => { steps[i].dataset.state = state; };

  async function run() {
    err.hidden = true;
    steps.forEach((s) => (s.dataset.state = 'waiting'));
    preview.hidden = true;
    compare.hidden = true;
    logosOn(true);
    setStep(0, 'active');
    const [all] = await Promise.all([Promise.all(COVERAGES.map((c) => pricesFor(quote, c))), wait(CHECK_MS)]);
    if (all.some((x) => x === null)) { logosOn(false); steps[0].dataset.state = 'waiting'; err.hidden = false; return; }
    const byCov = all as Row[][];
    // Company numbers: ascending $25,000 premium, then any carrier without a $25,000 rate (by name). Stable for every coverage.
    const names: string[] = [];
    for (const r of byCov[0].filter((x) => x.price > 0).sort((a, b) => a.price - b.price)) if (!names.includes(r.name)) names.push(r.name);
    const rest = new Set<string>();
    byCov.forEach((rows) => rows.forEach((r) => { if (!names.includes(r.name)) rest.add(r.name); }));
    names.push(...[...rest].sort());
    setStep(0, 'done');
    await askCompare(); // the logos keep rotating while the question is shown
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
        li.innerHTML = `<span>Company ${k + 1}:</span>${p ? `<b>${money(p)}/mo</b>` : '<span class="na">Not available</span>'}`;
        return li;
      }));
      preview.hidden = false;
      await wait(SHOW_MS);
      setStep(i + 2, 'done');
    }
    logosOn(false);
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
          fs.querySelector<HTMLElement>('[data-v61-yesnote]')!.hidden = b.dataset.v61Answer !== 'yes';
          try { sessionStorage.setItem(HEALTH_KEY, JSON.stringify(answers)); } catch { /* private mode */ }
          // A Yes shows the agent note; give it a moment to be read before the last question moves on.
          if (Object.keys(answers).length === 3) window.setTimeout(() => void showReady(), b.dataset.v61Answer === 'yes' ? 1500 : 0);
        };
      });
    });
  }

  injectStyles();
  const call = createLiveCall({ poll: () => ({}) });
  const on = $('[data-v61-on]');
  const off = $('[data-v61-off]');
  const connect = $<HTMLButtonElement>('[data-v61-connect]');
  const readyH = $('[data-v61-ready-h]');
  const connecting = $('[data-v61-connecting]');
  const state = (s: 'available' | 'unavailable') => {
    on.hidden = s !== 'available'; off.hidden = s === 'available';
    readyH.innerHTML = s === 'available' ? '<span class="v61-dot" aria-hidden="true"></span> Pricing Specialist Available Now' : 'Your 65 Estimated Rates Are Ready!';
  };
  // "Don't hang up" shows while the call is being set up (microphone, connecting, ringing).
  window.setInterval(() => {
    const show = ['mic', 'connecting', 'ringing'].includes(call.phase());
    // Brought into view above the call bar at the bottom of the screen when it first appears.
    if (show && connecting.hidden) window.setTimeout(() => connecting.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
    connecting.hidden = !show;
  }, 300);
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
    // Randy: with an agent available the call starts automatically (the browser then asks for the microphone);
    // the button stays as the way to start it again if the browser or the visitor stops it.
    if (s === 'available') void call.talkNow();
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
