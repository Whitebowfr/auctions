/// <reference types="jest" />
/**
 * Regression test for the closing-report bug: the sales list used to include
 * unsold lots because the filter tested `soldTo !== null` on a field the
 * backend never sent (undefined !== null is true).
 */
import { buildSalesFromBundles, mergeAuctionList } from './AuctionContext';
import { Enchere, Lot } from '../../../types';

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

describe('mergeAuctionList', () => {
  // Regression: refreshing /auction/:id blanked the page when the initial
  // list load resolved after loadSpecificEnchere and clobbered the cache
  const list = [{ id: 1, name: 'Vente 1' }, { id: 2, name: 'Vente 2' }] as unknown as Enchere[];

  it('keeps an entry already enriched by loadSpecificEnchere', () => {
    const prev = [{ ...list[0], name: 'Vente 1', participants: [{ id: 9 }], bundles: [], sales: [] }] as unknown as Enchere[];
    const merged = mergeAuctionList(list, prev);
    expect(merged[0].participants).toHaveLength(1);
    expect(merged[1].participants).toEqual([]);
  });

  it('replaces placeholders and drops entries no longer in the list', () => {
    const prev = [{ ...list[0], participants: [], bundles: [], sales: [] }, { id: 3, name: 'Gone' }] as Enchere[];
    const merged = mergeAuctionList(list, prev);
    expect(merged.map(e => e.id)).toEqual([1, 2]);
  });
});