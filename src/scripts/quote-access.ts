// Quote Access Funnel V1.0 (Randy, December 2026): the approved /demo/live-quote/ sequence on the real
// /get-rates/ and /free-quote/ results (src/components/quote/QuoteAccess.astro). The rates load behind the gate,
// blurred; the 3-digit access code unlocks them for this lead (kept for the browser session). Nothing is sent from
// the page: the orange button opens the visitor's own messaging app with the message filled in.

const KEY = 'ff-access-granted';

/** Quote Reference Number: FF- then the two-digit age and the last 4 digits of the phone (leading zeros kept). */
export const quoteRef = (age: unknown, phone: unknown) =>
  `FF-${String(age ?? '').replace(/\D/g, '').padStart(2, '0').slice(-2)}${String(phone ?? '').replace(/\D/g, '').slice(-4).padStart(4, '0')}`;

/** One displayed quote (V4.0 live-demo layout). */
export type QxQuote = { name: string; logo?: string | null; price: number; coverage: number };
/** Carrier logos for the comparison rows (the funnel's approved logo files), by company name. */
const LOGOS: Record<string, string> = {
  'mutual of omaha': 'wall/mutual-of-omaha.png', aflac: 'wall/aflac.png', transamerica: 'wall/transamerica.svg', 'gerber life': 'wall/gerber-life.png',
  'colonial penn': 'wall/colonial-penn.png', 'trinity life': 'wall/trinity-life.png', 'lincoln heritage': 'wall/lincoln-heritage.svg',
  'cvs / aetna': 'cvs-aetna-logo.png', aetna: 'cvs-aetna-logo.png', foresters: 'wall/foresters.svg', 'family benefit life': 'wall/family-benefit-life.png',
  'physicians mutual': 'wall/physicians-mutual.png', trustage: 'wall/trustage.svg',
};
export const logoFor = (name: string) => { const f = LOGOS[name.trim().toLowerCase()]; return f ? `/images/carriers/${f}` : null; };

export function createAccessGate(results: HTMLElement, checkCodeOnServer: (code: string) => Promise<'ok' | 'wrong' | 'error'>, authorizeSms: (version: string) => Promise<{ ok: boolean; queued: boolean }>, requestCodeText: () => Promise<boolean>) {
  const root = results.querySelector<HTMLElement>('[data-qx]');
  if (!root) return null;
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const steps = [...root.querySelectorAll<HTMLElement>('.dq-step')];
  const access = $('[data-qx-access]');
  const doneBtn = $<HTMLButtonElement>('[data-qx-done]');
  const step2 = $('[data-qx-step2]');
  const textBtn = $<HTMLButtonElement>('[data-qx-text]');
  let phoneShown = '';
  const wait = $('[data-qx-wait]');
  const codeForm = $<HTMLFormElement>('[data-qx-code]');
  const codeMsg = $('[data-qx-code-msg]');
  const boxes = [...root.querySelectorAll<HTMLInputElement>('[data-qx-box]')];
  const logoBox = $('[data-qx-logos]');
  const logoImgs = [...logoBox.querySelectorAll<HTMLImageElement>('img')];
  const stepsList = $('[data-qx-steps]');
  const accessWraps = [...root.querySelectorAll<HTMLElement>('.dq-access-wrap')];
  const qResults = $('[data-qx-results]');
  const lockedNote = $('[data-qx-locked-note]');
  const slotEls = [...root.querySelectorAll<HTMLElement>('[data-qx-slot]')];
  const optin = $<HTMLFormElement>('[data-qx-optin]');
  const optinRow = $('[data-qx-optin-row]');
  const optinBox = $<HTMLInputElement>('[data-qx-optin-box]');
  const optinMsg = $('[data-qx-optin-msg]');
  let smsConsent = false;
  /** V4.1: one request per state: without SMS consent the checkbox + YES, TEXT ME MY ACCESS CODE; with it, the
   *  TEXT ME MY 3-DIGIT ACCESS CODE button (the visitor's own message to the access line). */
  const showConsentState = () => { optin.hidden = smsConsent; textBtn.hidden = !smsConsent; };
  optinBox.addEventListener('change', () => { optinRow.dataset.window = optinBox.checked ? 'off' : 'on'; if (optinBox.checked) optinMsg.textContent = ''; });
  optin.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!optinBox.checked) { optinMsg.textContent = 'Please check the box above to authorize text messages.'; optinBox.focus(); return; }
    const btn = $<HTMLButtonElement>('[data-qx-optin-confirm]');
    btn.disabled = true;
    optinMsg.textContent = 'Saving...';
    const r = await authorizeSms(optin.dataset.version ?? '').catch(() => ({ ok: false, queued: false }));
    const ok = r.ok;
    btn.disabled = false;
    if (!ok) { optinMsg.textContent = 'We could not save your authorization. Please try again, or call us for your access code.'; return; }
    smsConsent = true;
    showConsentState();
    // Never claims a text was sent: outbound texting starts only once it is approved and active.
    codeStatus(r.queued, true);
  });
  let quotes: QxQuote[] = [];
  let rot = 0;
  let rotTimer = 0;
  const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  /** Fills the cards lowest first; while locked they rotate through the same quotes (each logo with its own figures). */
  function fill() {
    const ranked = [...quotes].sort((a, b) => a.price - b.price);
    const k = qResults.dataset.locked === 'true' && ranked.length ? rot % ranked.length : 0;
    const sorted = ranked.slice(k).concat(ranked.slice(0, k));
    slotEls.forEach((el, i) => {
      const q = sorted[i];
      el.hidden = !q && quotes.length > 0;
      // V4.1: placeholder prices while locked; the real premiums only after the access code.
      el.querySelector<HTMLElement>('[data-f="price"]')!.textContent = q && qResults.dataset.locked !== 'true' ? money(q.price) : '00.00';
      el.querySelector<HTMLElement>('[data-f="cov"]')!.textContent = q ? q.coverage.toLocaleString('en-US') : '00,000';
      const img = el.querySelector<HTMLImageElement>('[data-f="logo"]')!;
      const name = el.querySelector<HTMLElement>('[data-f="name"]')!;
      const logo = q ? q.logo ?? logoFor(q.name) : null;
      if (logo) { img.src = logo; img.alt = q!.name; img.hidden = false; name.hidden = true; }
      else { img.hidden = true; img.removeAttribute('src'); img.alt = ''; name.hidden = false; name.textContent = q ? q.name : 'Insurance Company'; }
    });
  }
  function lockCards(on: boolean) {
    qResults.dataset.locked = String(on);
    lockedNote.hidden = !on;
    window.clearInterval(rotTimer);
    rot = 0;
    if (on) rotTimer = window.setInterval(() => { if (quotes.length) { rot += 1; fill(); } }, 2500);
    fill();
  }
  const COMPARE_MS = 11200;
  const RUN_MS = [COMPARE_MS, 3000, 3000, 3000, 4000];
  const PAUSE_MS = 1500;
  let lead = '';
  let onGrant: (() => void) | null = null;
  let timers: number[] = [];
  let logoTimer = 0;
  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
  const locked = () => results.dataset.gate === 'locked';

  const granted = (id: string) => { try { return sessionStorage.getItem(KEY) === id; } catch { return false; } };
  /** Rates actually generated for this visitor: priced cards plus the real comparison rows. */
  const rateCount = () => quotes.length;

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
  doneBtn.addEventListener('click', () => {
    if (!step2.hidden) return;
    step2.hidden = false;
    doneBtn.hidden = true;
  });
  /** V4.3: what the visitor sees after a code text request. Never claims delivery: the Dialer sends it (Telnyx). */
  function codeStatus(queued: boolean, authorized = false) {
    optinMsg.textContent = queued
      ? `${authorized ? 'Text messages are authorized. ' : ''}We are texting your access code${phoneShown ? ` to ${phoneShown}` : ''} from (469) 968-0782. It normally arrives within a few minutes. No text? Call us below.`
      : `${authorized ? 'Text messages are authorized. ' : ''}We could not text your code just now. Please call us below for your access code.`;
    if (queued && locked()) wait.hidden = false;
  }
  textBtn.addEventListener('click', async () => {
    textBtn.disabled = true;
    optinMsg.textContent = 'Requesting your access code...';
    const queued = await requestCodeText().catch(() => false);
    codeStatus(queued);
    window.setTimeout(() => { textBtn.disabled = false; }, 60_000); // one request a minute
  });

  function open() {
    results.dataset.gate = 'open';
    // V4.0: the sequence and access boxes close; the quotes show at once, lowest first, without rotation.
    stepsList.hidden = true;
    accessWraps.forEach((w) => (w.hidden = true));
    lockCards(false);
    timers.forEach(clearTimeout);
    timers = [];
    cycleLogos(false);
    try { sessionStorage.setItem(KEY, lead); } catch {}
    const cb = onGrant;
    onGrant = null;
    cb?.();
  }
  let checking = false;
  const checkCode = async () => {
    const v = boxes.map((b) => b.value).join('');
    if (v.length < 3) { codeMsg.textContent = ''; return; }
    if (checking) return;
    checking = true;
    const r = await checkCodeOnServer(v).catch(() => 'error' as const);
    checking = false;
    // The visitor changed a digit while the check was running: check the current code instead.
    if (boxes.map((b) => b.value).join('') !== v) return void checkCode();
    if (r === 'ok') {
      codeMsg.textContent = 'Quotes unlocked.';
      open();
      qResults.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } else {
      codeMsg.textContent = r === 'wrong' ? 'That access code is not correct. Please try again.' : 'We could not check the code just now. Please try again.';
      // A wrong code clears the boxes so the next three digits are a fresh entry.
      if (r === 'wrong') { boxes.forEach((b) => (b.value = '')); boxes[0].focus(); }
    }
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
    /** V4.0: the visitor's real quotes (called on every price update). */
    /** V4.0.1: whether this lead already gave affirmative texting consent (hides the second authorization). */
    setSmsConsent(given: boolean) { smsConsent = given; showConsentState(); },
    setQuotes(list: QxQuote[]) { quotes = list.filter((q) => Number.isFinite(q.price) && q.price > 0); fill(); },
    /** Quote Funnel V3.0 trial (opts.v3, preview only): no access code; an orange attention line before the final step,
     *  the final step reads Solution Found / Recommend speaking with a live agent., then the rates open unblurred. */
    start(leadId: string, ref: string, then: () => void, info: Record<string, string> = {}, opts: { v3?: boolean } = {}): boolean {
      lead = leadId;
      const attn = root!.querySelector<HTMLElement>('[data-qx-attn]');
      if (attn) attn.hidden = true;
      for (const [k, v] of Object.entries(info)) { const el = root!.querySelector<HTMLElement>(`[data-qx-sum="${k}"]`); if (el) el.textContent = v; }
      root!.hidden = false;
      if (!opts.v3 && granted(leadId)) { results.dataset.gate = 'open'; qResults.hidden = false; stepsList.hidden = true; accessWraps.forEach((w) => (w.hidden = true)); lockCards(false); then(); return false; }
      stepsList.hidden = false;
      accessWraps.forEach((w) => (w.hidden = false));
      lockCards(true);
      onGrant = then;
      // V4.1: nothing priced shows during the calculation sequence (results section and coverage controls hidden).
      results.dataset.gate = 'calc';
      qResults.hidden = true;
      root!.hidden = false;
      timers.forEach(clearTimeout);
      timers = [];
      $('[data-qx-ref]').textContent = ref;
      phoneShown = info.Phone ?? '';
      access.hidden = true; step2.hidden = true; wait.hidden = true;
      doneBtn.hidden = false; codeMsg.textContent = '';
      optinBox.checked = false; optinRow.dataset.window = 'on'; optinMsg.textContent = ''; showConsentState();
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
      // V4.3 trial: the retired voicemail check is not part of the approved sequence.
      steps.forEach((st) => { st.hidden = !!opts.v3 && st.dataset.kind === 'failed'; });
      if (opts.v3) {
        // V4.4 trial: one chained sequence. Each step starts only after the one before it has finished, and
        // "Preparing Your Insurance Quotes..." finishes only once the visitor's real quotes have loaded (a slow or
        // failed price request shows the funnel's existing "Still loading" / Try Again message meanwhile). The
        // attention line, Solution Found and the rates therefore never appear before the quotes exist.
        const shown = steps.filter((st) => !st.hidden);
        const lastStep = shown[shown.length - 1];
        const run = (i: number) => {
          const st = shown[i];
          if (st === lastStep) {
            later(() => {
              if (attn) attn.hidden = false;
              later(() => {
                st.dataset.state = 'done';
                const l = st.querySelector<HTMLElement>('.dq-step__label')!;
                l.replaceChildren('Solution Found', Object.assign(document.createElement('span'), { className: 'dq-step__sub', textContent: 'Recommend speaking with a live agent.' }));
                // V3.0 trial: the rates open by themselves, unblurred (no access code, no instructions).
                later(() => { if (attn) attn.hidden = true; const cred = root.querySelector<HTMLElement>('[data-qx-cred]'); if (cred) cred.hidden = false; qResults.hidden = false; open(); qResults.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 2200);
              }, RUN_MS[RUN_MS.length - 1]);
            }, PAUSE_MS);
            return;
          }
          const needsQuotes = (st.dataset.doneText ?? '').includes('{n}');
          const done = () => {
            if (needsQuotes && rateCount() === 0) { later(done, 300); return; }
            st.dataset.state = st.dataset.kind ?? 'done';
            st.querySelector<HTMLElement>('.dq-step__label')!.textContent = (st.dataset.doneText ?? '').replace('{n}', String(rateCount()));
            if (i === 0) cycleLogos(false);
            run(i + 1);
          };
          later(() => {
            st.dataset.state = 'active';
            if (i === 0) cycleLogos(true);
            later(done, i === 0 ? COMPARE_MS : RUN_MS[steps.indexOf(st)]);
          }, i === 0 ? 0 : PAUSE_MS);
        };
        run(0);
        return true;
      }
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
      // After Solution Found: the green box and the locked pricing ($00.00 placeholders) appear together.
      later(() => { access.hidden = false; qResults.hidden = false; results.dataset.gate = 'locked'; }, t + 1200);
      return true;
    },
  };
}
