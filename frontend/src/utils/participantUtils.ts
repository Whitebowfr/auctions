// Participant management utility functions

import { formatAsPhoneNumber } from "./formatters.ts";

/** A participant row produced by the bulk import form (client fields only). */
export type BulkImportedParticipant = {
  client: { name: string; email: string; phone: string; address: string; notes: string };
};

/** Sales of an auction that belong to a participant (match by client id, never participation id). */
export const salesOfParticipant = <T extends { participantId?: number }>(
  sales: T[],
  participant?: { client?: { id?: number } } | null
): T[] => sales.filter(s => s.participantId === participant?.client?.id);

/**
 * Bill lot selection: keep only the lots the user checked in the dialog.
 * `selectedSaleIds` holds bundle (lot) ids; `purchases` are lot-shaped rows whose `id` is the lot id.
 * Regression guard: the bill must never include unselected lots.
 */
export const filterPurchasesForBill = <T extends { id: number }>(purchases: T[], selectedSaleIds: number[]): T[] =>
  purchases.filter(p => selectedSaleIds.includes(p.id));

/**
 * Process bulk import text and convert to participant objects
 * @param {string} bulkText - CSV-style text input with participant data
 * @returns {Array} - Array of participant objects
 */
export const processBulkImport = (bulkText: string): BulkImportedParticipant[] => {
  const lines = bulkText.split('\n').filter(line => line.trim());
  return lines.map((line, index) => {
    const [name, email, phone, address] = line.split(';').map(item => item.trim());
    return {
      client: {
        name: name || `Participant ${index + 1}`,
        email: email || '',
        phone: formatAsPhoneNumber(phone || '') || '',
        address: address || '',
        notes: 'Added via bulk import'
      }
    };
  });
};
