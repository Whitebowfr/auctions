// Participant management utility functions

import { Client } from "../../../types";
import { formatAsPhoneNumber } from "./formatters.ts";
import { getRootUrl } from "./utils.ts";

/** A participant row produced by the bulk import form (client fields only). */
export type BulkImportedParticipant = {
  client: { name: string; email: string; phone: string; address: string; notes: string };
};

/**
 * Filters out participants already in this auction
 * @param {Array} globalParticipants - All participants in the system
 * @param {Array} auctionParticipants - Participants already in this auction
 * @returns {Array} - Available participants not in this auction
 */
export const getAvailableParticipants = (globalParticipants: Client[], auctionParticipants: any[]) => {
  return globalParticipants.filter(global =>
    !auctionParticipants.some(auction =>
      auction.email.toLowerCase() === (global.email || '').toLowerCase()
    )
  );
};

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
        phone: formatAsPhoneNumber(phone) || '',
        address: address || '',
        notes: 'Added via bulk import'
      }
    };
  });
};

/**
 * Update an existing participant with new form data
 * @param {number} participantId - ID of the participant to update
 * @param {Object} formData - New participant data
 * @returns {Promise} - Promise resolving to the updated participant
 */
export const updateParticipant = async (participantId: number, formData: Partial<Client>) => {
  const response = await fetch(getRootUrl() + `/api/clients/${participantId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: formData.name,
      email: formData.email,
      phone: formData.phone,
      address: formData.address,
      notes: formData.notes
    }),
  });

  if (!response.ok) {
    throw new Error('Failed to update participant');
  }

  return response.json();
};
