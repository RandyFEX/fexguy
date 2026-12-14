// Quote Access Funnel V1.0 (Randy, December 2026): the approved /demo/live-quote/ sequence on the real
// /get-rates/ and /free-quote/ results (src/components/quote/QuoteAccess.astro). The rates load behind the gate,
// blurred; the 3-digit access code unlocks them for this lead (kept for the browser session). Nothing is sent from
// the page: the orange button opens the visitor's own messaging app with the message filled in.
import { smsHref, isIOS } from '@/scripts/sms-link.js';

/** SHA-256 of "ff-access:" + the access code (the code itself is not in the page). */
const CODE_HASH = '3f6ac8d11f8fe8835811bfb3a0ab7e8313ff2f96c432e2237972f3e26b5f8b4a';
const KEY = 'ff-access-granted';

/** Quote Reference Number: FF- then the two-digit age and the last 4 digits of the phone (leading zeros kept). */
export const quoteRef = (age: unknown, phone: unknown) =>
  `FF-${String(age ?? '').replace(/\D/g, '').padStart(2, '0').slice(-2)}${String(phone ?? '').replace(/\D/g, '').slice(-4).padStart(4, '0')}`;

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function createAccessGate(results: HTMLElement) {
  const root = results.querySelector<HTMLElement>('[data-qx]');
  if (!root) return null;
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const steps = [...root.querySelectorAll<HTMLElement>('.dq-step')];
  const access = $('[data-qx-access]');
  const best = $('[data-qx-best]');
  const remind = $<HTMLButtonElement>('[data-qx-remind]');
  const doneBtn = $<HTMLButtonElement>('[data-qx-done]');
  const step2 = $('[data-qx-step2]');
  const textBtn = $<HTMLAnchorElement>('[data-qx-text]');
  const wait = $('[data-qx-wait]');
  const codeForm = $<HTMLFormElement>('[data-qx-code]');
  const codeMsg = $('[data-qx-code-msg]');
  const boxes = [...root.querySelectorAll<HTMLInputElement>('[data-qx-box]')];
  const logoBox = $('[data-qx-logos]');
  const logoImgs = [...logoBox.querySelectorAll<HTMLImageElement>('img')];
  const BEST_DELAY_MS = 10000;
  const REMIND_DELAY_MS = 5000;
  const COMPARE_MS = 11200;
  const RUN_MS = [COMPARE_MS, 3000, 3000, 3000, 4000];
  const PAUSE_MS = 1500;
  let lead = '';
  let onGrant: (() => void) | null = null;
  let timers: number[] = [];
  let logoTimer = 0;
  let bestTimer = 0;
  let accessShownAt = 0;
  let textUsed = false;
  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
  const locked = () => results.dataset.gate === 'locked';

  const granted = (id: string) => { try { return sessionStorage.getItem(KEY) === id; } catch { return false; } };
  /** Rates actually generated for this visitor: priced cards plus the real comparison rows. */
  const rateCount = () =>
    results.querySelectorAll('.qf-card[data-state="ok"]').length +
    [...results.querySelectorAll('.qf-cmp__row')].filter((r) => !r.querySelector('.qf-blur')).length;

  function cycleLogos(on: boolean) {
    window.clearInterval(logoTimer);
    logoImgs.forEach((img) => { img.hidden = true; img.classList.remove('is-in'); img.style.order = ''; img.loading = 'eager'; });
    logoBox.hidden = !on;
    if (!on) return;
    let next = 0;
    const shown: HTMLImageElement[] = [];
    const tick = () => {
      if (shown.length >= 5) { const old = shown.shift()!; old.hidden = true; old.classList.remove('is-in'); }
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
  function checkBest() {
    if (!accessShownAt || !locked()) return;
    const elapsed = Date.now() - accessShownAt;
    if (elapsed >= REMIND_DELAY_MS && elapsed < BEST_DELAY_MS && !textUsed) remind.hidden = false;
    if (elapsed >= BEST_DELAY_MS) {
      remind.hidden = true;
      best.hidden = false;
      window.clearInterval(bestTimer);
      best.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
  document.addEventListener('visibilitychange', checkBest);
  doneBtn.addEventListener('click', () => {
    if (!step2.hidden) return;
    step2.hidden = false;
    doneBtn.hidden = true;
    accessShownAt = Date.now();
    window.clearInterval(bestTimer);
    bestTimer = window.setInterval(checkBest, 1000);
  });
  textBtn.addEventListener('click', () => { textUsed = true; remind.hidden = true; if (locked()) wait.hidden = false; });
  remind.addEventListener('click', () => textBtn.scrollIntoView({ behavior: 'smooth', block: 'center' }));

  function open() {
    results.dataset.gate = 'open';
    root!.hidden = true;
    timers.forEach(clearTimeout);
    timers = [];
    cycleLogos(false);
    window.clearInterval(bestTimer);
    try { sessionStorage.setItem(KEY, lead); } catch {}
    const cb = onGrant;
    onGrant = null;
    cb?.();
  }
  const checkCode = async () => {
    const v = boxes.map((b) => b.value).join('');
    if (v.length < 3) { codeMsg.textContent = ''; return; }
    if ((await sha256(`ff-access:${v}`)) === CODE_HASH) {
      codeMsg.textContent = 'Rates unlocked.';
      open();
      results.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } else codeMsg.textContent = 'That access code is not correct. Please try again.';
  };
  boxes.forEach((box, i) => {
    box.addEventListener('input', () => {
      box.value = box.value.replace(/\D/g, '').slice(-1);
      if (box.value && boxes[i + 1]) boxes[i + 1].focus();
      void checkCode();
    });
    box.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !box.value && boxes[i - 1]) boxes[i - 1].focus(); });
    box.addEventListener('paste', (e) => {
      const digits = (e.clipboardData?.getData('text') ?? '').replace(/\D/g, '').slice(0, 3 - i);
      if (!digits) return;
      e.preventDefault();
      [...digits].forEach((d, j) => (boxes[i + j].value = d));
      boxes[Math.min(i + digits.length, 2)].focus();
      void checkCode();
    });
  });
  codeForm.addEventListener('submit', (e) => { e.preventDefault(); void checkCode(); });

  return {
    /** Gate this lead's results (no-op once this browser session entered the code for it). Returns true when gated. */
    start(leadId: string, ref: string, then: () => void): boolean {
      lead = leadId;
      if (granted(leadId)) { results.dataset.gate = 'open'; root!.hidden = true; then(); return false; }
      onGrant = then;
      results.dataset.gate = 'locked';
      root!.hidden = false;
      timers.forEach(clearTimeout);
      timers = [];
      $('[data-qx-ref]').textContent = ref;
      $('[data-qx-ref2]').textContent = ref;
      textBtn.href = smsHref(root!.dataset.sms, `Please text me my 3-digit access code and help me with my insurance quotes. My Quote Reference Number is ${ref}.`, isIOS(navigator)) || '#';
      access.hidden = true; best.hidden = true; remind.hidden = true; step2.hidden = true; wait.hidden = true;
      doneBtn.hidden = false; textUsed = false; accessShownAt = 0; codeMsg.textContent = '';
      boxes.forEach((b) => (b.value = ''));
      steps.forEach((st) => {
        st.dataset.state = 'waiting';
        const l = st.querySelector<HTMLElement>('.dq-step__label')!;
        l.dataset.text ??= l.textContent ?? '';
        l.textContent = l.dataset.text;
      });
      const finish = (st: HTMLElement) => {
        st.dataset.state = st.dataset.kind ?? 'done';
        st.querySelector<HTMLElement>('.dq-step__label')!.textContent = (st.dataset.doneText ?? '').replace('{n}', String(rateCount()));
      };
      later(() => { steps[0].dataset.state = 'active'; cycleLogos(true); }, 0);
      later(() => { finish(steps[0]); cycleLogos(false); }, COMPARE_MS);
      let t = COMPARE_MS;
      for (let i = 1; i < steps.length; i++) {
        const st = steps[i];
        t += PAUSE_MS;
        later(() => (st.dataset.state = 'active'), t);
        t += RUN_MS[i];
        later(() => finish(st), t);
      }
      later(() => { access.hidden = false; }, t + 1200);
      return true;
    },
  };
}
