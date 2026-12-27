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

  it('rejects a duplicate bidder number in the same enchere (409)', async () => {
    const newcomer = await post('/api/clients', { name: 'Numero en double' });
    const res = await post(`/api/encheres/${enchereId}/participants`, { clientId: newcomer.body.id, localNumber: 1 });
    assert.equal(res.status, 409);
    assert.equal(res.body.message, "Ce numéro d'enchérisseur est déjà utilisé");
    // The same number in another enchere is fine
    const other = await post(`/api/encheres/${otherEnchereId}/participants`, { clientId: newcomer.body.id, localNumber: 1 });
    assert.equal(other.status, 201);
  });

  it('rejects an explicit participation id that is already taken (409)', async () => {
    const parts = await api(`/api/encheres/${enchereId}/participants`);
    const usedId = parts.body[0].id;
    const newcomer = await post('/api/clients', { name: 'Conflit Id' });
    const res = await post(`/api/encheres/${enchereId}/participants`, {
      clientId: newcomer.body.id, localNumber: 9, participationId: usedId
    });
    assert.equal(res.status, 409);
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

  it('REGRESSION: persists participant notes on add', async () => {
    const client = await post('/api/clients', { name: 'Participant Notes' });
    const added = await post(`/api/encheres/${enchereId}/participants`, { clientId: client.body.id, localNumber: 9, notes: 'VIP' });
    assert.equal(added.status, 201);
    assert.equal(added.body.notes, 'VIP');
  });

  it('keeps a null localNumber absent instead of storing 0', async () => {
    const client = await post('/api/clients', { name: 'Sans Numero' });
    const added = await post(`/api/encheres/${enchereId}/participants`, { clientId: client.body.id, localNumber: null });
    assert.equal(added.status, 201);
    assert.equal(added.body.localNumber, undefined);
    // A second numberless participant must not collide with a phantom 0
    const other = await post('/api/clients', { name: 'Sans Numero Bis' });
    const added2 = await post(`/api/encheres/${enchereId}/participants`, { clientId: other.body.id, localNumber: null });
    assert.equal(added2.status, 201);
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

    const junk = await patch(`/api/participation/${partId}/payment`, { paid: 'payé' });
    assert.equal(junk.status, 400, 'non-numeric payment status must be rejected');
    const after = await api(`/api/encheres/${enchereId}/participants`);
    assert.equal(after.body.find((p: any) => p.id === partId)?.paid, null, 'stored value untouched');
  });

  describe('REGRESSION: bulk transfer replaces the target list atomically', () => {
    it('copies every source participant, notes and local numbers included', async () => {
      const target = await post('/api/encheres', { name: 'VENTE CIBLE TRANSFERT', date: '2026-06-25' });
      const targetId = target.body.id;

      // A source participant carrying notes, to prove notes travel with the transfer
      const vip = await post('/api/clients', { name: 'VIP Transfert' });
      await post(`/api/encheres/${enchereId}/participants`, { clientId: vip.body.id, localNumber: 99, notes: 'Très VIP' });
      // A source participant with a payment status, to prove it does NOT travel
      const payer = await post('/api/clients', { name: 'Payeur Transfert' });
      const payerPart = await post(`/api/encheres/${enchereId}/participants`, { clientId: payer.body.id, localNumber: 98 });
      await patch(`/api/participation/${payerPart.body.id}/payment`, { paid: 2 });

      // Target starts with a participant who must be replaced
      const old = await post('/api/clients', { name: 'Vieux Participant Cible' });
      await post(`/api/encheres/${targetId}/participants`, { clientId: old.body.id, localNumber: 1, notes: 'old' });

      const sourceParts = (await api(`/api/encheres/${enchereId}/participants`)).body;
      const res = await post(`/api/encheres/${enchereId}/participants/transfer`, { targetEnchereId: targetId });
      assert.equal(res.status, 200);
      assert.equal(res.body.transferred, sourceParts.length);

      const targetParts = (await api(`/api/encheres/${targetId}/participants`)).body;
      assert.equal(targetParts.length, sourceParts.length);
      assert.ok(!targetParts.some((p: any) => p.client?.id === old.body.id), 'old target participants are replaced');
      assert.ok(targetParts.every((p: any) => sourceParts.some((s: any) => s.client?.id === p.client?.id && s.localNumber === p.localNumber)), 'clients and local numbers carried over');
      assert.ok(targetParts.some((p: any) => p.notes === 'Très VIP'), 'notes carried over');
      assert.ok(targetParts.every((p: any) => p.paid === 0), 'payment status is reset to unpaid on the copy');
      // Source untouched
      assert.equal((await api(`/api/encheres/${enchereId}/participants`)).body.length, sourceParts.length);
    });

    it('validates the destination (400/404)', async () => {
      assert.equal((await post(`/api/encheres/${enchereId}/participants/transfer`, {})).status, 400);
      assert.equal((await post(`/api/encheres/${enchereId}/participants/transfer`, { targetEnchereId: enchereId })).status, 400);
      assert.equal((await post(`/api/encheres/${enchereId}/participants/transfer`, { targetEnchereId: 999999 })).status, 404);
      assert.equal((await post('/api/encheres/999999/participants/transfer', { targetEnchereId: 1 })).status, 404);
    });

    it('refuses when a target participant has sold lots (400)', async () => {
      const target = await post('/api/encheres', { name: 'VENTE CIBLE PROTEGEE', date: '2026-06-26' });
      const targetId = target.body.id;
      const buyer = await post('/api/clients', { name: 'Acheteur Cible Protegee' });
      await post(`/api/encheres/${targetId}/participants`, { clientId: buyer.body.id, localNumber: 1 });
      const lot = await post(`/api/encheres/${targetId}/lots`, { name: 'Lot protege', startingPrice: 10, number: '1' });
      assert.equal((await post(`/api/lots/${lot.body.id}/sell`, { clientId: buyer.body.id, soldPrice: 50 })).status, 200);

      const res = await post(`/api/encheres/${enchereId}/participants/transfer`, { targetEnchereId: targetId });
      assert.equal(res.status, 400);
      assert.equal(res.body.message, 'Impossible de retirer un participant ayant des lots adjugés');
      // target list untouched
      const parts = await api(`/api/encheres/${targetId}/participants`);
      assert.ok(parts.body.some((p: any) => p.client?.id === buyer.body.id), 'guarded participant is still there');
    });
  });
});
