// Inbound Pricing Funnel V2.0 (Randy, December 2026; private preview): /get-rates/ only, loaded from quote-funnel.ts
// after the contact form. Real prices are calculated by the existing pricing API but never shown (no premiums or
// coverage amounts in this flow). The purpose answer goes to the lead record and the Dialer (POST /api/quote/ action
// 'purpose'); the green button starts the existing Live Connect browser call. GA4-only milestones (no personal data,
// no purpose, nothing to Meta): quote_pricing_complete, quote_purpose_selected, quote_live_click,
// quote_live_connected, quote_live_failed.

import { jsonHeaders } from '@/scripts/quote-funnel';
import { createLiveCall, livePresence, injectStyles } from '@/scripts/live-connect';

type Quote = { age: number; gender: string; tobacco: unknown };
const COVERAGES = [25000, 20000, 15000, 10000, 5000];
const STEP_MS = 3000; // V2.3: each calculation statement shows at least 3 seconds
const PLANS_MS = 3000; // V2.5: "Checking available plans for your ... needs..." after the purpose choice
const CHECKING_MS = 2000; // V2.3: "Checking which plan will be right for you..."
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const track = (name: string) => window.dispatchEvent(new CustomEvent('ff:funnel', { detail: { name } }));

// Existing logo files for carriers the pricing engine can return (one file each; carriers without a file are left out).
const LOGOS: [RegExp, string][] = [
  [/aetna/i, 'cvs-aetna-logo.png'], [/mutual of omaha/i, 'wall/mutual-of-omaha.png'], [/transamerica/i, 'wall/transamerica.svg'],
  [/gerber/i, 'wall/gerber-life.png'], [/colonial penn/i, 'wall/colonial-penn.png'], [/aflac/i, 'wall/aflac.png'],
  [/foresters/i, 'wall/foresters.svg'], [/lincoln heritage/i, 'wall/lincoln-heritage.svg'], [/trinity/i, 'wall/trinity-life.png'],
  [/family benefit/i, 'wall/family-benefit-life.png'],
];

/** Carrier names priced for one coverage (null = request failed after retries). */
async function pricedCarriers(q: Quote, coverage: number): Promise<string[] | null> {
  const body = JSON.stringify({ age: q.age, gender: q.gender, tobacco: q.tobacco, coverage });
  for (const pause of [0, 1000, 2500]) {
    if (pause) await wait(pause);
    try {
      const r = await fetch('/api/price-explorer/', { method: 'POST', headers: jsonHeaders(), body, credentials: 'same-origin', cache: 'no-store' });
      if (r.status >= 400 && r.status < 500) return null;
      if (!r.ok) continue;
      const j = (await r.json()) as Record<string, any>;
      const names: string[] = [];
      for (const c of j.categories ?? []) for (const car of c.carriers ?? []) if (car?.carrier) names.push(String(car.carrier));
      for (const x of j.comparison ?? []) names.push(String(x.carrier || x.name || ''));
      return names.filter(Boolean);
    } catch { /* retried */ }
  }
  return null;
}

let running = false;

export function startInboundV2(results: HTMLElement, quote: Quote, info: { state: string }) {
  const found = results.querySelector<HTMLElement>('[data-v2-root]');
  if (!found || running) return;
  const root: HTMLElement = found;
  running = true;
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  results.dataset.v2 = '';
  results.dataset.gate = 'calc';
  root.hidden = false;
  const calc = $('[data-v2-calc]'), done = $('[data-v2-done]'), err = $('[data-v2-error]');
  const steps = [...root.querySelectorAll<HTMLElement>('[data-v2-step]')];
  const who = `a ${quote.age}-year-old ${quote.gender === 'female' ? 'female' : 'male'} in ${info.state}`;
  steps.forEach((s) => {
    const t = s.querySelector('[data-v2-step-text]')!;
    t.replaceChildren('Checking for ', Object.assign(document.createElement('strong'), { textContent: String(s.dataset.v2Step).toUpperCase() }), ` insurance rates for ${who}.`);
  });
  root.scrollIntoView({ block: 'start', behavior: 'smooth' });

  // Continuous scroll with one copy of each logo: a logo that leaves on the left is moved to the end of the row.
  const logoBox = $('[data-v2-logos]'), trackEl = $('[data-v2-track]');
  let raf = 0, x = 0, last = 0;
  function logosOn(files: string[]) {
    trackEl.replaceChildren(...files.map((f) => Object.assign(document.createElement('img'), { src: `/images/carriers/${f}`, alt: '', width: 120, height: 48, decoding: 'async' })));
    logoBox.hidden = !files.length;
    if (!files.length || raf) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = (t: number) => {
      const dt = last ? Math.min(64, t - last) : 16; last = t;
      x -= (reduce ? 0.02 : 0.06) * dt;
      const first = trackEl.firstElementChild as HTMLElement | null;
      if (first && -x > first.offsetWidth + 24) { x += first.offsetWidth + 24; trackEl.appendChild(first); }
      trackEl.style.transform = `translateX(${x}px)`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }
  const logosOff = () => { cancelAnimationFrame(raf); raf = 0; logoBox.hidden = true; };

  async function run() {
    err.hidden = true;
    steps.forEach((s) => (s.dataset.state = 'waiting'));
    steps[0].dataset.state = 'active';
    const all = Promise.all(COVERAGES.map((c) => pricedCarriers(quote, c)));
    // Logos of the carriers the engine actually priced (first answer), each once, as soon as it arrives.
    void pricedCarriers(quote, COVERAGES[3]).then((names) => {
      const files: string[] = [];
      for (const n of names ?? []) { const hit = LOGOS.find(([re]) => re.test(n)); if (hit && !files.includes(hit[1])) files.push(hit[1]); }
      if (files.length && calc.isConnected && !calc.hidden) logosOn(files);
    });
    await wait(STEP_MS);
    steps[0].dataset.state = 'done';
    steps[1].dataset.state = 'active';
    await wait(STEP_MS);
    steps[1].dataset.state = 'done';
    steps[2].dataset.state = 'active';
    const [res] = await Promise.all([all, wait(STEP_MS)]);
    if (res.some((r) => r === null || !r.length)) { logosOff(); steps.forEach((s) => (s.dataset.state = 'waiting')); err.hidden = false; return; }
    steps[2].dataset.state = 'done';
    logosOff();
    track('quote_pricing_complete');
    showDone();
  }
  $('[data-v2-retry]').onclick = () => void run();

  // Live Connect (existing): presence for the available-now line, the call only from the button.
  injectStyles();
  const call = createLiveCall({ poll: () => ({}) });
  const presence = () => Promise.race([livePresence(), wait(8000).then(() => 'unavailable' as const)]);
  const on = $('[data-v2-on]'), off = $('[data-v2-off]'), avail = $('[data-v2-avail]'), mic = $('[data-v2-mic]');
  const setAvail = (s: 'available' | 'unavailable') => { avail.hidden = s !== 'available'; on.hidden = s !== 'available'; off.hidden = s === 'available'; };

  async function showDone() {
    calc.hidden = true;
    done.hidden = false;
    root.scrollIntoView({ block: 'start', behavior: 'smooth' });
    $('#v2-done-h').focus({ preventScroll: true });
    await wait(CHECKING_MS);
    $('[data-v2-checking]').hidden = true;
    const fs = $('[data-v2-purpose]');
    fs.hidden = false;
    fs.querySelectorAll<HTMLButtonElement>('[data-v2-pick]').forEach((b) => {
      b.onclick = () => {
        if (fs.dataset.picked) return;
        fs.dataset.picked = '1';
        b.setAttribute('aria-pressed', 'true');
        const purpose = b.dataset.v2Pick as 'burial' | 'cremation' | 'other';
        track('quote_purpose_selected');
        // V2.5: a 3-second processing screen while the purpose is saved and availability is checked.
        const label = purpose === 'other' ? 'FUNERAL EXPENSE' : purpose.toUpperCase();
        $('[data-v2-plans-purpose]').textContent = label;
        done.hidden = true;
        $('[data-v2-plans]').hidden = false;
        const saved = fetch('/api/quote/', { method: 'POST', headers: jsonHeaders(), credentials: 'same-origin', cache: 'no-store', body: JSON.stringify({ action: 'purpose', purpose }) }).catch(() => null);
        void showFinal(Promise.all([saved, wait(PLANS_MS)]));
      };
    });
  }

  async function showFinal(before: Promise<unknown>) {
    const [s] = await Promise.all([presence(), before]);
    setAvail(s);
    // The final screen replaces the processing screen.
    $('[data-v2-plans]').hidden = true;
    $('[data-v2-final]').hidden = false;
    $('#v2-perfect').focus({ preventScroll: true });
    root.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  // Milestones from the existing call phases; "Tap Allow" while the browser asks for the microphone.
  let prev = 'idle';
  window.setInterval(() => {
    const p = call.phase();
    mic.hidden = p !== 'mic';
    if (p !== prev) {
      if (p === 'connected') track('quote_live_connected');
      if (['failed', 'unanswered', 'declined', 'mic-denied'].includes(p)) track('quote_live_failed');
      prev = p;
    }
  }, 300);
  const connect = $<HTMLButtonElement>('[data-v2-connect]');
  connect.addEventListener('click', async () => {
    if (call.phase() !== 'idle' && !['declined', 'unanswered', 'failed', 'ended', 'mic-denied'].includes(call.phase())) return;
    track('quote_live_click');
    // Checked again on the click: only a logged-in, available agent gets the call.
    connect.disabled = true;
    const s = await presence();
    connect.disabled = false;
    if (s !== 'available') { setAvail('unavailable'); track('quote_live_failed'); return; }
    void call.talkNow();
  });

  void run();
}
