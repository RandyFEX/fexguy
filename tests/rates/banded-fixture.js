// Test helper (V1.5): a banded product (Transamerica) needs one rate per
// face-amount band its ages can buy; TEST-ONLY fakes reuse each made-up rate
// for every such band (the declared unconfirmed cells are left out, as in the
// real dataset).
export function banded(p, records) {
  if (!p.bands) return records;
  const cap = (age) => (p.faceAmountByAge ?? []).find((r) => age >= r.minAge && age <= r.maxAge)?.max ?? p.faceAmount.max;
  const skip = (b, r) => (p.unconfirmedRates ?? []).some((u) => u.band === b && u.age === r.issueAge && u.gender === r.gender && u.tobacco === r.tobacco);
  const out = records.flatMap((r) => p.bands.filter((b) => b.min <= cap(r.issueAge) && !skip(b.band, r)).map((b) => ({ ...r, band: b.band })));
  // V1.8: Premier rates (no tobacco split) in the Premier bands, from the non-tobacco made-up rate.
  if (p.premier)
    for (const r of out) if (r.tobacco === 'non-tobacco' && p.premier.bands.includes(r.band)) out.push({ ...r, tobacco: 'premier' });
  return out;
}
