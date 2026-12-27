import { computeBillTotals } from './formatters.ts';

describe('computeBillTotals', () => {
  // Regression guard for the money on the bill: a 100 € lot is TTC (fees are HT,
  // TVA 20% added on the fee amount), fees at 11.9%.
  it('adds 11.9% fees + 20% TVA on fees to a TTC total', () => {
    const t = computeBillTotals(100, 11.9);
    expect(t.frais).toBeCloseTo(11.9);
    expect(t.tvaFrais).toBeCloseTo(2.38);
    expect(t.sousTotal2).toBeCloseTo(14.28);
    expect(t.total).toBeCloseTo(114.28);
    // "Dont TVA" on the TTC adjudication price: 100 × 0,2/1,2
    expect(t.dontTva).toBeCloseTo(100 * (0.2 / 1.2));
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
});