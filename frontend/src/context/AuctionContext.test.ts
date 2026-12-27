/// <reference types="jest" />
/**
 * Regression test for the closing-report bug: the sales list used to include
 * unsold lots because the filter tested `soldTo !== null` on a field the
 * backend never sent (undefined !== null is true).
 */
import { buildSalesFromBundles } from './AuctionContext';
import { Lot } from '../../../types';

describe('buildSalesFromBundles', () => {
  it('keeps sold lots only', () => {
    const bundles = [
      { id: 1, soldToId: 10, finalPrice: 100 },
      { id: 2, soldToId: null },
      { id: 3 } // unsold: no soldToId at all
    ] as unknown as Lot[];

    expect(buildSalesFromBundles(bundles).map(l => l.id)).toEqual([1]);
  });

  it('returns an empty list when nothing sold', () => {
    const bundles = [{ id: 1, soldToId: null }] as unknown as Lot[];
    expect(buildSalesFromBundles(bundles)).toEqual([]);
  });
});