/// <reference types="jest" />
import { processBulkImport, salesOfParticipant, filterPurchasesForBill } from './participantUtils';

describe('processBulkImport', () => {
  // Regression: a line with fewer than 4 fields left phone undefined and crashed
  it('does not crash on short lines', () => {
    const result = processBulkImport('Jean Dupont;jean@x.fr');
    expect(result[0].client.name).toBe('Jean Dupont');
    expect(result[0].client.email).toBe('jean@x.fr');
    expect(result[0].client.phone).toBe('');
    expect(result[0].client.address).toBe('');
  });

  it('parses a full line', () => {
    const result = processBulkImport('Alice;alice@x.fr;0612345678;1 rue des Lilas');
    expect(result[0].client.phone).toBe('06 12 34 56 78');
    expect(result[0].client.address).toBe('1 rue des Lilas');
  });
});

describe('salesOfParticipant', () => {
  // Regression: the bill dialog matched sales by participation row id instead of client id
  it('matches sales by client id, not participation id', () => {
    const participant = { id: 42, client: { id: 7 } } as any;
    const sales = [
      { participantId: 7, bundleId: 1 },   // right buyer
      { participantId: 42, bundleId: 2 },  // trap: participation id, must NOT match
      { participantId: 9, bundleId: 3 },
    ];
    expect(salesOfParticipant(sales, participant)).toEqual([{ participantId: 7, bundleId: 1 }]);
  });

  it('returns nothing for a participant without a client', () => {
    expect(salesOfParticipant([{ participantId: 7 }], null)).toEqual([]);
  });
});

describe('filterPurchasesForBill', () => {
  // Regression: the bill must only contain the lots checked in the dialog (bundle ids)
  it('keeps only the lots whose id was selected', () => {
    const purchases = [{ id: 1 }, { id: 2 }, { id: 3 }];
    expect(filterPurchasesForBill(purchases, [1, 3])).toEqual([{ id: 1 }, { id: 3 }]);
  });

  it('returns nothing when no lot is selected', () => {
    expect(filterPurchasesForBill([{ id: 1 }], [])).toEqual([]);
  });
});