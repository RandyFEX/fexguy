// Future Follow-Up Request V2.0 (Randy, December 2026): funeralfunds.com/future/. The fourteen intervals the prospect
// can pick (1-7 DAYS, 1-7 WEEKS; no months) and the follow-up date. Shared by the page and the server.
// The date is the calendar date in Funeral Funds' time zone (Dallas, America/Chicago) that many days after the
// submission; the Dialer callback is set for 10:00 AM Central on that date.

export const FOLLOW_UP_TZ = 'America/Chicago';
export const FOLLOW_UP_HOUR = 10;

/** @type {{ id: string, label: string, days: number, kind: 'day' | 'week' }[]} */
export const FOLLOW_UP_INTERVALS = [
  ...[1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: `d${n}`, label: `${n} DAY${n > 1 ? 'S' : ''}`, days: n, kind: /** @type {const} */ ('day') })),
  ...[1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: `w${n}`, label: `${n} WEEK${n > 1 ? 'S' : ''}`, days: 7 * n, kind: /** @type {const} */ ('week') })),
];

/** Offset (ms) of a time zone from UTC at a given instant. */
function tzOffset(ms, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}

/**
 * The follow-up for an interval id, counted from `now` (ms). null for an unknown id.
 * @param {string} id @param {number} now
 */
export function followUpFor(id, now) {
  const iv = FOLLOW_UP_INTERVALS.find((x) => x.id === id);
  if (!iv) return null;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: FOLLOW_UP_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  const day = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + iv.days));
  const date = day.toISOString().slice(0, 10);
  const guess = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), FOLLOW_UP_HOUR);
  const at = new Date(guess - tzOffset(guess - tzOffset(guess, FOLLOW_UP_TZ), FOLLOW_UP_TZ)).toISOString();
  const dateLabel = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(day);
  return { interval: iv.id, label: iv.label, days: iv.days, date, at, dateLabel };
}
