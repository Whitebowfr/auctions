/**
 * API tests for participation routes.
 *
 * Includes regression tests for the soldTo/soldToId bug: the "participant has
 * purchased lots" guards used to read `lot.soldTo.id` (always undefined on db
 * rows) and either crashed or silently let guarded deletions through.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { api, post, put, patch, del } from './helpers.ts';

describe('Participations API', () => {
  let enchereId: number;
  let otherEnchereId: number;
  let buyerId: number;   // participant who buys a lot
  let bystanderId: number; // participant who buys nothing

  before(async () => {
    const enchere = await post('/api/encheres', { name: 'VENTE TEST PARTICIPATIONS', date: '2026-06-20' });
    enchereId = enchere.body.id;
    const other = await post('/api/encheres', { name: 'AUTRE VENTE', date: '2026-06-21' });
    otherEnchereId = other.body.id;

    const buyer = await post('/api/clients', { name: 'Acheteur Actif' });
    buyerId = buyer.body.id;
    const bystander = await post('/api/clients', { name: 'Spectateur' });
    bystanderId = bystander.body.id;

    await post(`/api/encheres/${enchereId}/participants`, { clientId: buyerId, localNumber: 1 });
    await post(`/api/encheres/${enchereId}/participants`, { clientId: bystanderId, localNumber: 2 });
  });

  /** Sell a lot in `enchereId` to `clientId`; returns the lot id. */
  async function sellLot(clientId: number, number: string, price = 100): Promise<number> {
    const lot = await post(`/api/encheres/${enchereId}/lots`, { name: `Lot ${number}`, starting_price: 10, number });
    const sold = await post(`/api/lots/${lot.body.id}/sell`, { clientId, soldPrice: price });
    assert.equal(sold.status, 200, 'lot sale should succeed');
    return lot.body.id;
  }

  it('validates addParticipant inputs', async () => {
    assert.equal((await post(`/api/encheres/${enchereId}/participants`, {})).status, 400);
    assert.equal((await post('/api/encheres/999999/participants', { clientId: buyerId })).status, 404);
    assert.equal((await post(`/api/encheres/${enchereId}/participants`, { clientId: 999999 })).status, 404);
  });

  it('rejects adding the same client twice (409)', async () => {
    const res = await post(`/api/encheres/${enchereId}/participants`, { clientId: buyerId, localNumber: 3 });
    assert.equal(res.status, 409);
    assert.equal(res.body.message, 'Ce client participe déjà à cette enchère');
  });

  it('adds a participant as unpaid (201)', async () => {
    const newcomer = await post('/api/clients', { name: 'Nouveau Participant' });
    const res = await post(`/api/encheres/${enchereId}/participants`, { clientId: newcomer.body.id, localNumber: 7 });
    assert.equal(res.status, 201);
    assert.equal(res.body.localNumber, 7);
    assert.equal(res.body.paid, 0); // PaymentStatus.Unpaid
    assert.equal(res.body.client.id, newcomer.body.id);
  });

  it('lists only participants of the requested enchere', async () => {
    const res = await api(`/api/encheres/${enchereId}/participants`);
    assert.equal(res.status, 200);
    assert.ok(res.body.length >= 2);
    assert.ok(res.body.every((p: any) => p.enchereId === enchereId));
  });

  it('updates a participant local number (PUT)', async () => {
    const res = await put(`/api/encheres/${enchereId}/participants/${bystanderId}`, { localNumber: 42 });
    assert.equal(res.status, 200);
    assert.equal(res.body.localNumber, 42);
  });

  describe('REGRESSION: participants who purchased lots cannot be removed', () => {
    it('removeParticipant refuses when the participant bought lots (400, no crash)', async () => {
      await sellLot(buyerId, 'REG-1');
      const res = await del(`/api/encheres/${enchereId}/participants/${buyerId}`);
      assert.equal(res.status, 400);
      assert.equal(res.body.message, 'Impossible de retirer un participant ayant des lots adjugés');
    });

    it('removeParticipant allows removing a participant who bought nothing (200, persisted)', async () => {
      // Give the bystander a purchase, then refund-free removal check on a fresh client
      const free = await post('/api/clients', { name: 'Sans Achat' });
      await post(`/api/encheres/${enchereId}/participants`, { clientId: free.body.id, localNumber: 99 });

      const res = await del(`/api/encheres/${enchereId}/participants/${free.body.id}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.message, 'Participant retiré avec succès');

      const after = await api(`/api/encheres/${enchereId}/participants`);
      assert.ok(!after.body.some((p: any) => p.client?.id === free.body.id), 'participant should be gone');
    });

    it('deleteParticipationById refuses when the participant bought lots (400)', async () => {
      const parts = await api(`/api/encheres/${enchereId}/participants`);
      const buyerPart = parts.body.find((p: any) => p.client?.id === buyerId);
      assert.ok(buyerPart, 'buyer participation exists');

      const res = await del(`/api/participation/${buyerPart.id}`);
      assert.equal(res.status, 400);
      assert.equal(res.body.message, 'Impossible de retirer un participant ayant des lots adjugés');
    });

    it('deleteParticipationById with ?force=true bypasses the guard (200)', async () => {
      const parts = await api(`/api/encheres/${enchereId}/participants`);
      const buyerPart = parts.body.find((p: any) => p.client?.id === buyerId);

      const res = await del(`/api/participation/${buyerPart.id}?force=true`);
      assert.equal(res.status, 200);
      assert.equal(res.body.message, 'Participation supprimée avec succès');

      const after = await api(`/api/encheres/${enchereId}/participants`);
      assert.ok(!after.body.some((p: any) => p.client?.id === buyerId), 'participation should be gone');
    });

    it('returns 404 for an unknown participation id', async () => {
      const res = await del('/api/participation/999999');
      assert.equal(res.status, 404);
      assert.equal(res.body.message, 'Participation introuvable');
    });
  });

  it('updates payment status (PATCH), including explicit null', async () => {
    const parts = await api(`/api/encheres/${enchereId}/participants`);
    const partId = parts.body[0].id;

    const paidByCard = await patch(`/api/participation/${partId}/payment`, { paid: 2 });
    assert.equal(paidByCard.status, 200);
    assert.equal(paidByCard.body.paid, 2);

    const noBill = await patch(`/api/participation/${partId}/payment`, { paid: null });
    assert.equal(noBill.status, 200);
    assert.equal(noBill.body.paid, null);

    assert.equal((await patch('/api/participation/999999/payment', { paid: 1 })).status, 404);
  });
});
