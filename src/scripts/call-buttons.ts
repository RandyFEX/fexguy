// Quote call buttons (Randy, December 2026): "Book a Free / Consultation" beside the condensed phone number.
// 1. The number is narrowed with scaleX(0.78); its negative side margins return the removed width, measured from
//    the digits this device renders, so the group stays centered with even padding on any font.
// 2. The two text groups are aligned on the same centerline by their visible letters (ink), not their line boxes:
//    the consultation lines are moved by the difference (a fraction of a pixel to a few pixels).
const SCALE = 0.78;
const ctx = document.createElement('canvas').getContext('2d');

/** Ink top and bottom of one line of text, relative to the top of its line box. */
function ink(el: HTMLElement, text: string) {
  const cs = getComputedStyle(el);
  if (!ctx) return null;
  ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const m = ctx.measureText(text);
  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
  const base = (lh - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
  return { top: base - m.actualBoundingBoxAscent, bottom: base + m.actualBoundingBoxDescent, lh };
}

function fit() {
  document.querySelectorAll<HTMLElement>('.qf-card__mail').forEach((btn) => {
    const num = btn.querySelector<HTMLElement>('.qf-card__mail-num > span');
    const lines = btn.querySelector<HTMLElement>('.qf-card__mail-lines');
    if (!num || !lines) return;
    num.style.marginInline = '0px';
    const w = num.offsetWidth;
    if (!w) return;
    num.style.marginInline = `${(-(1 - SCALE) * w) / 2}px`;
    const rows = [...lines.children] as HTMLElement[];
    const a = ink(num, num.textContent ?? '');
    const first = rows[0] && ink(rows[0], rows[0].textContent ?? '');
    const last = rows.at(-1) && ink(rows.at(-1)!, rows.at(-1)!.textContent ?? '');
    if (!a || !first || !last) return;
    lines.style.transform = '';
    const nb = num.getBoundingClientRect();
    const lb = lines.getBoundingClientRect();
    const numCenter = nb.top + (a.top + a.bottom) / 2;
    const linesCenter = (lb.top + first.top + (lb.bottom - last.lh + last.bottom)) / 2;
    const dy = numCenter - linesCenter;
    if (Math.abs(dy) > 0.25) lines.style.transform = `translateY(${dy.toFixed(2)}px)`;
  });
}

let raf = 0;
const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); };
schedule();
window.addEventListener('resize', schedule);
document.fonts?.ready.then(schedule).catch(() => {});
