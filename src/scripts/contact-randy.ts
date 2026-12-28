// Contact Randy form V1.2 (Randy, December 2026; /about/, src/lib/contact/contact-form.ts). The quote funnel's
// contact step behavior (src/scripts/quote-funnel.ts): the curved arrow appears at STEP 1 once every field is valid;
// REQUEST RANDY CONTACT ME saves the lead at once (POST /api/quote/ action contact) and, with the TEXT ME box
// unchecked, the arrow moves to the box for the 5-second consent window. Checking it records the consent on the same
// lead (action contact-sms) and continues at once; otherwise the window ends after 5 seconds. Never a second lead.
// The policy review ad's intent and article travel with the lead (src/scripts/quote-entry.ts).
import { isValidName } from '../../server/quote/name.js';
import { toE164US } from '../../server/quote/phone.js';
import { leadSourceFields } from '@/scripts/lead-source';
import { entrySource, readContactEntry } from '@/scripts/quote-entry';

const root = document.querySelector<HTMLElement>('[data-contact-randy]');
if (root) init(root);

function init(root: HTMLElement) {
  const form = root.querySelector<HTMLFormElement>('[data-cr-form]')!;
  const first = root.querySelector<HTMLInputElement>('#cr-first')!;
  const last = root.querySelector<HTMLInputElement>('#cr-last')!;
  const email = root.querySelector<HTMLInputElement>('#cr-email')!;
  const phone = root.querySelector<HTMLInputElement>('#cr-phone')!;
  const submit = root.querySelector<HTMLButtonElement>('[data-cr-submit]')!;
  const smsBox = root.querySelector<HTMLInputElement>('[data-cr-sms]')!;
  const cgroup = root.querySelector<HTMLElement>('[data-cr-cgroup]')!;
  const arrowPath = root.querySelector<SVGPathElement>('[data-cr-arrow-path]')!;
  const halo = root.querySelector<SVGPathElement>('[data-cr-arrow-halo]')!;
  const smsPara = root.querySelector<HTMLElement>('[data-cr-sms-para]')!;
  const status = root.querySelector<HTMLElement>('[data-cr-status]')!;
  const done = root.querySelector<HTMLElement>('[data-cr-done]')!;
  const WINDOW_MS = Math.max(0, Number(root.dataset.smsWindow ?? 5)) * 1000;
  const entry = readContactEntry();
  // Future Follow-Up Request V2.0 (/future/): one of the fourteen interval buttons must be selected (one click).
  const future = root.dataset.form === 'future';
  const picks = [...root.querySelectorAll<HTMLButtonElement>('[data-fu-pick]')];
  const pickError = root.querySelector<HTMLElement>('#cr-followUp-error');
  let followUp = '';
  for (const b of picks)
    b.addEventListener('click', () => {
      followUp = b.dataset.fuPick ?? '';
      for (const o of picks) o.setAttribute('aria-pressed', o === b ? 'true' : 'false');
      if (pickError) { pickError.textContent = ''; pickError.hidden = true; }
      updateArrow();
    });
  // Arriving from the policy review ad: the form in view.
  if (location.hash === '#contact-randy') requestAnimationFrame(() => root.scrollIntoView({ block: 'start' }));

  const clean = (v: string) => v.trim().replace(/\s+/g, ' ');
  const phoneOk = (v: string) => toE164US(v) !== null;
  const valid = () => isValidName(clean(first.value)) && isValidName(clean(last.value)) && phoneOk(phone.value) && email.value.trim() !== '' && email.checkValidity() && (!future || followUp !== '');
  const fieldError = (input: HTMLInputElement, msg: string) => {
    const p = root.querySelector<HTMLElement>(`#${input.id}-error`)!;
    p.textContent = msg;
    p.hidden = !msg;
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  };
  const setStatus = (msg: string, error = false) => {
    status.textContent = msg;
    status.classList.toggle('is-error', error);
  };

  // The quote funnel's two-stage arrow, drawn the same way (STEP 1, then the TEXT ME checkbox).
  let arrowAt: 'none' | 'cta' | 'sms' = 'none';
  function setArrow(at: 'none' | 'cta' | 'sms') {
    arrowAt = at;
    cgroup.dataset.arrow = at;
    cgroup.dataset.window = at === 'none' ? 'off' : 'on';
    draw();
  }
  function draw() {
    if (!cgroup.offsetParent || arrowAt === 'none') return;
    const g = cgroup.getBoundingClientRect();
    const btn = submit.getBoundingClientRect();
    let d: string;
    if (arrowAt === 'cta') {
      const cx = btn.left - g.left + btn.width / 2, by = btn.bottom - g.top;
      const sx = cx - 90, sy = by + 32;
      d = `M ${sx} ${sy} C ${cx - 40} ${sy + 4}, ${cx} ${sy}, ${cx} ${by + 9}`;
      cgroup.style.setProperty('--qf-ax', '0px');
      cgroup.style.setProperty('--qf-ay', '-9px');
    } else {
      const b = smsBox.getBoundingClientRect();
      const tx = b.left - g.left + b.width / 2, ty = b.top - g.top + b.height / 2;
      const sx = g.width / 2 - 40, sy = btn.bottom - g.top + 26;
      const c1x = g.width / 2 + 40, c1y = sy + 10, c2x = tx - 30, c2y = ty + 56;
      const ux0 = tx - c2x, uy0 = ty - c2y, ul = Math.hypot(ux0, uy0) || 1;
      const back = b.height / 2 + 14;
      const ex = tx - (ux0 / ul) * back, ey = ty - (uy0 / ul) * back;
      d = `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${ex} ${ey}`;
      const dx = ex - c2x, dy = ey - c2y, len = Math.hypot(dx, dy) || 1;
      cgroup.style.setProperty('--qf-ax', `${((dx / len) * 9).toFixed(1)}px`);
      cgroup.style.setProperty('--qf-ay', `${((dy / len) * 9).toFixed(1)}px`);
    }
    arrowPath.setAttribute('d', d);
    halo.setAttribute('d', d);
  }
  window.addEventListener('resize', draw);
  new ResizeObserver(draw).observe(root);
  void smsPara;

  let submitting = false;
  let windowDone: ((given: boolean) => void) | null = null;
  let retryLead = '';
  function updateArrow() { if (!windowDone && !submitting) setArrow(valid() ? 'cta' : 'none'); }
  form.addEventListener('input', updateArrow);
  form.addEventListener('change', updateArrow);

  function consentWindow(): Promise<boolean> {
    return new Promise((resolve) => {
      let timer = 0;
      const end = (given: boolean) => {
        if (!windowDone) return;
        windowDone = null;
        window.clearTimeout(timer);
        smsBox.removeEventListener('change', onChange);
        setArrow('none');
        resolve(given);
      };
      const onChange = () => { if (smsBox.checked) end(true); };
      windowDone = end;
      smsBox.addEventListener('change', onChange);
      setArrow('sms');
      timer = window.setTimeout(() => end(false), WINDOW_MS);
    });
  }

  const headers = () => ({ 'Content-Type': 'application/json', Accept: 'application/json', ...(/(?:^|;\s*)ff_tm_ui=1(?:;|$)/.test(document.cookie) ? { 'X-Owner-Test': '1' } : {}) });
  async function api(body: Record<string, unknown>) {
    try {
      const res = await fetch('/api/quote/', { method: 'POST', headers: headers(), body: JSON.stringify(body), credentials: 'same-origin' });
      return { http: res.status, body: (await res.json().catch(() => ({}))) as Record<string, any> };
    } catch {
      return { http: 0, body: {} as Record<string, any> };
    }
  }
  const source = () => {
    const f = leadSourceFields();
    return {
      page: f['Submission Page'], landingPage: f['Landing Page'], trafficSource: f['Traffic Source'], referrer: f['Referrer'],
      utmSource: f['UTM Source'], utmMedium: f['UTM Medium'], utmCampaign: f['UTM Campaign'], utmTerm: f['UTM Term'], utmContent: f['UTM Content'],
      ...entrySource(entry),
    };
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    // REQUEST RANDY CONTACT ME again during the window continues now.
    if (windowDone) return windowDone(smsBox.checked);
    if (submitting) return;
    const givenName = clean(first.value), lastName = clean(last.value), mail = email.value.trim();
    const okFirst = isValidName(givenName), okLast = isValidName(lastName), okPhone = phoneOk(phone.value), okEmail = mail !== '' && email.checkValidity();
    fieldError(first, okFirst ? '' : 'Please enter your first name.');
    fieldError(last, okLast ? '' : 'Please enter your last name.');
    fieldError(email, okEmail ? '' : 'Please enter a valid email address.');
    fieldError(phone, okPhone ? '' : 'Please enter a 10-digit US mobile number.');
    if (!okFirst) return first.focus();
    if (!okLast) return last.focus();
    if (!okEmail) return email.focus();
    if (!okPhone) return phone.focus();
    if (future && !followUp) {
      if (pickError) { pickError.textContent = 'Please choose when you would like me to follow up.'; pickError.hidden = false; }
      return picks[0]?.focus();
    }
    submitting = true;
    submit.disabled = true;
    setStatus('Sending your request…');
    const smsWindow = !smsBox.checked && WINDOW_MS > 0;
    const windowP = smsWindow ? consentWindow() : null;
    if (!smsWindow) setArrow('none');
    const { http, body } = await api({
      action: 'contact', givenName, lastName, email: mail, phone: phone.value.trim(),
      consentVersion: root.dataset.consentVersion, smsConsent: smsBox.checked, smsConsentVersion: root.dataset.smsConsentVersion,
      ...(smsWindow ? { smsWindow: true } : {}), source: source(), ...(retryLead ? { retry: retryLead } : {}),
      ...(future ? { form: 'future', followUp } : {}),
    });
    submitting = false;
    submit.disabled = false;
    if (http !== 200 || body.status !== 'ok') {
      (windowDone as ((given: boolean) => void) | null)?.(false);
      const map: Record<string, HTMLInputElement> = { first, last, email, phone };
      const input = typeof body.field === 'string' ? map[body.field] : undefined;
      if (input) {
        setStatus('');
        fieldError(input, body.message ?? 'Please check this field.');
        return input.focus();
      }
      if (typeof body.lead === 'string') retryLead = body.lead;
      setStatus(body.message ?? 'Sorry, we couldn\u2019t send your request. Please try again, or call 888-862-9456.', true);
      return status.focus();
    }
    retryLead = '';
    setStatus('');
    if (smsWindow) {
      const given = await windowP!;
      // The decision goes onto the same lead (and the held lead goes to the dialer with it).
      const rec = api({ action: 'contact-sms', lead: body.lead, token: body.token, given }).catch(() => null);
      await Promise.race([rec, new Promise((r) => setTimeout(r, 2500))]);
    }
    const dateEl = done.querySelector<HTMLElement>('[data-fu-date]');
    if (dateEl) dateEl.textContent = String(body.followUp?.dateLabel ?? '');
    form.hidden = true;
    done.hidden = false;
    done.focus({ preventScroll: true });
  });
}
