import { computeBillTotals, formatAsPhoneNumber, tvaFromTtc } from './formatters.ts';

describe('formatAsPhoneNumber', () => {
  it('keeps the French "+33 X XX .." grouping', () => {
    expect(formatAsPhoneNumber('+33612345678')).toBe('+33 6 12 34 56 78');
    expect(formatAsPhoneNumber('0553641259')).toBe('05 53 64 12 59');
  });

  it('does not mangle foreign numbers starting with +', () => {
    // Regression: the old code assumed "+33" and ate a digit of any other code
    expect(formatAsPhoneNumber('+39 333 123')).toBe('+39 33 31 23');
  });
});

describe('computeBillTotals', () => {
  // Regression guard for the money on the bill: lot prices are TTC, the 11.9%
  // fee is TTC too (its TVA is included, not added), fees at 11.9%.
  it('total = TTC lots + 11.9% TTC fees (TVA included in the fee)', () => {
    const t = computeBillTotals(100, 11.9);
    expect(t.frais).toBeCloseTo(11.9);
    expect(t.tvaFrais).toBeCloseTo(11.9 * (0.2 / 1.2));
    expect(t.sousTotal2).toBeCloseTo(11.9);
    expect(t.total).toBeCloseTo(111.9);
    // "Dont TVA" on the TTC adjudication price: 100 × 0,2/1,2
    expect(t.dontTva).toBeCloseTo(tvaFromTtc(100));
  });

  it('applies 20% TVA on frais en sus too', () => {
    const t = computeBillTotals(0, 11.9, 50);
    expect(t.tvaFraisEnSus).toBeCloseTo(10);
    expect(t.total).toBeCloseTo(60);
  });

  it('returns the lot amount alone with a zero rate', () => {
    const t = computeBillTotals(250, 0);
    expect(t.total).toBeCloseTo(250);
  });

  it('rounds every part to centimes so the printed lines add up', () => {
    // Unrounded, the fee (2.00396…) and its TVA would round inconsistently
    // against Sous-total 2; rounded parts must sum exactly to the totals.
    const t = computeBillTotals(16.84, 11.9, 0.02);
    const cents = (x: number) => Math.round(x * 100);
    expect(cents(t.sousTotal2)).toBe(cents(t.frais) + cents(0.02) + cents(t.tvaFraisEnSus));
    expect(cents(t.total)).toBe(cents(16.84) + cents(t.sousTotal2));
  });
});