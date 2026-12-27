/**
 * API tests for /api/lots and /api/encheres/:enchereId/lots
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { api, post, put, del } from './helpers.ts';

describe('Lots API', () => {
  let enchereId: number;
  let clientId: number;

  before(async () => {
    const enchere = await post('/api/encheres', { name: 'VENTE TEST LOTS', date: '2026-06-15', address: 'Marmande' });
    enchereId = enchere.body.id;
    const client = await post('/api/clients', { name: 'Acheteur Lots' });
    clientId = client.body.id;
    await post(`/api/encheres/${enchereId}/participants`, { clientId, localNumber: 1 });
  });

  it('requires a name when creating a lot (400)', async () => {
    const res = await post(`/api/encheres/${enchereId}/lots`, { starting_price: 10 });
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'Le nom est requis');
  });

  it('returns 404 when the target enchere does not exist', async () => {
    const res = await post('/api/encheres/999999/lots', { name: 'Orphelin', starting_price: 10 });
    assert.equal(res.status, 404);
    assert.equal(res.body.message, 'Enchère introuvable');
  });

  it('normalizes snake_case payloads to camelCase rows', async () => {
    const res = await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot snake_case', starting_price: 123.5, number: '42' });
    assert.equal(res.status, 201);
    assert.equal(res.body.startingPrice, 123.5);
    assert.equal(res.body.enchereId, enchereId);
    assert.equal(res.body.number, '42');
  });

  it('accepts camelCase payloads (what the frontend actually sends)', async () => {
    const res = await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot camelCase', startingPrice: 99.9, number: '43' });
    assert.equal(res.status, 201);
    assert.equal(res.body.startingPrice, 99.9, 'startingPrice must not be silently dropped');
  });

  it('orders bundles by suffix-aware lot number in GET /encheres/:id', async () => {
    const sortEnchere = await post('/api/encheres', { name: 'VENTE TRI DETAIL', date: '2026-06-17' });
    const sortEnchereId = sortEnchere.body.id;
    // Inserted out of order on purpose
    for (const number of ['10', '9quater', '9ter', '9bis', '9', '2']) {
      await post(`/api/encheres/${sortEnchereId}/lots`, { name: `Lot ${number}`, starting_price: 10, number });
    }
    const res = await api(`/api/encheres/${sortEnchereId}`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.bundles.map((l: any) => l.number), ['2', '9', '9bis', '9ter', '9quater', '10']);
  });

  it('updates a lot (PUT) and keeps the old number when omitted', async () => {
    const created = await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot à modifier', starting_price: 20, number: '77' });
    const lotId = created.body.id;

    const res = await put(`/api/lots/${lotId}`, { name: 'Lot modifié' });
    assert.equal(res.status, 200);
    assert.equal(res.body.name, 'Lot modifié');
    assert.equal(res.body.number, '77'); // preserved
    assert.equal(res.body.startingPrice, 20); // preserved
  });

  it('rejects a non-numeric starting price (400) on create and update', async () => {
    assert.equal((await post(`/api/encheres/${enchereId}/lots`, { name: 'X', startingPrice: 'abc' })).status, 400);
    const created = await post(`/api/encheres/${enchereId}/lots`, { name: 'Y', startingPrice: 10 });
    assert.equal((await put(`/api/lots/${created.body.id}`, { name: 'Y', startingPrice: 'abc' })).status, 400);
  });

  it('returns 404 for unknown lots', async () => {
    assert.equal((await api('/api/lots/999999')).status, 404);
    assert.equal((await put('/api/lots/999999', { name: 'X' })).status, 404);
    assert.equal((await del('/api/lots/999999')).status, 404);
  });

  describe('selling a lot', () => {
    it('requires clientId and soldPrice (400)', async () => {
      const lot = await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot non vendu', starting_price: 5, number: '50' });
      assert.equal((await post(`/api/lots/${lot.body.id}/sell`, {})).status, 400);
      assert.equal((await post(`/api/lots/${lot.body.id}/sell`, { clientId })).status, 400);
    });

    it("rejects selling to a participant not registered for this enchere (400)", async () => {
      const outsider = await post('/api/clients', { name: 'Non inscrit' });
      const lot = await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot litigieux', starting_price: 5, number: '51' });
      const res = await post(`/api/lots/${lot.body.id}/sell`, { clientId: outsider.body.id, soldPrice: 10 });
      assert.equal(res.status, 400);
      assert.equal(res.body.message, "Le participant n'est pas inscrit à cette enchère");
      await del(`/api/clients/${outsider.body.id}`);
    });

    it('rejects negative or non-numeric prices (400)', async () => {
      const lot = await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot prix invalide', starting_price: 5, number: '53' });
      assert.equal((await post(`/api/lots/${lot.body.id}/sell`, { clientId, soldPrice: -50 })).status, 400);
      assert.equal((await post(`/api/lots/${lot.body.id}/sell`, { clientId, soldPrice: 'abc' })).status, 400);
      // Nothing was recorded (an unsold lot has no soldToId/finalPrice)
      const res = await api(`/api/lots/${lot.body.id}`);
      assert.equal(res.body.soldToId == null, true);
      assert.equal(res.body.finalPrice, undefined);
    });

    it('marks a lot as sold for a registered participant', async () => {
      const lot = await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot adjugé', starting_price: 100, number: '52' });
      const res = await post(`/api/lots/${lot.body.id}/sell`, { clientId, soldPrice: 250 });
      assert.equal(res.status, 200);
      assert.equal(res.body.soldToId, clientId);
      assert.equal(res.body.finalPrice, 250);
      assert.equal(res.body.soldTo.id, clientId); // embedded client for convenience
    });

    it('re-selling a lot updates the price (regression: stale finalPrice)', async () => {
      const lot = await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot revendu', starting_price: 100, number: '54' });
      await post(`/api/lots/${lot.body.id}/sell`, { clientId, soldPrice: 250 });
      const res = await post(`/api/lots/${lot.body.id}/sell`, { clientId, soldPrice: 300 });
      assert.equal(res.status, 200);
      assert.equal(res.body.finalPrice, 300, 'finalPrice must not keep the previous sale price');
      assert.equal((await api(`/api/lots/${lot.body.id}`)).body.finalPrice, 300);
    });

    it('unsells a lot: buyer and price are cleared and the lot becomes deletable', async () => {
      const lot = await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot déadjugé', starting_price: 100, number: '55' });
      await post(`/api/lots/${lot.body.id}/sell`, { clientId, soldPrice: 250 });

      const res = await post(`/api/lots/${lot.body.id}/unsell`, {});
      assert.equal(res.status, 200);
      // soldToId comes back absent (normalize's ?? drops the null), not null
      assert.equal(res.body.soldToId == null, true);
      assert.equal(res.body.finalPrice, undefined);
      assert.equal(res.body.soldTo, undefined, 'the embedded buyer must be gone');

      // The sale was a correction mistake: the lot is no longer protected from deletion
      assert.equal((await del(`/api/lots/${lot.body.id}`)).status, 200);
    });

    it('refuses to unsell a lot that was never sold (400) or does not exist (404)', async () => {
      const lot = await post(`/api/encheres/${enchereId}/lots`, { name: 'Jamais adjugé', starting_price: 10, number: '56' });
      assert.equal((await post(`/api/lots/${lot.body.id}/unsell`, {})).status, 400);
      assert.equal((await post(`/api/lots/999999/unsell`, {})).status, 404);
    });
  });

  it('deletes a lot (200) and it disappears', async () => {
    const lot = await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot supprimable', starting_price: 1, number: '60' });
    const res = await del(`/api/lots/${lot.body.id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.message, 'Lot supprimé avec succès');
    assert.equal((await api(`/api/lots/${lot.body.id}`)).status, 404);
  });

  it('REGRESSION: refuses to delete an adjudged lot (400)', async () => {
    const lot = await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot adjugé indélébile', starting_price: 10, number: '61' });
    await post(`/api/lots/${lot.body.id}/sell`, { clientId, soldPrice: 100 });

    const res = await del(`/api/lots/${lot.body.id}`);
    assert.equal(res.status, 400);
    assert.match(res.body.message, /adjugé/);
    // Still there
    assert.equal((await api(`/api/lots/${lot.body.id}`)).status, 200);
  });
});
