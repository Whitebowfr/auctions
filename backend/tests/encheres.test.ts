/**
 * API tests for /api/encheres
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { api, post, put, del } from './helpers.ts';

describe('Encheres API', () => {
  it('rejects creation without name or date (400, French message)', async () => {
    const res = await post('/api/encheres', { address: 'Marmande' });
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'Le nom et la date sont requis');
  });

  it('creates an enchere (201)', async () => {
    const res = await post('/api/encheres', { name: 'VENTE PRINTEMPS', date: '2026-05-10', address: 'Marmande' });
    assert.equal(res.status, 201);
    assert.ok(res.body.id > 0);
    assert.equal(res.body.name, 'VENTE PRINTEMPS');
  });

  it('lists encheres sorted by date descending', async () => {
    await post('/api/encheres', { name: 'VENTE RECENTE', date: '2026-12-01' });
    const res = await api('/api/encheres');
    assert.equal(res.status, 200);
    const dates = res.body.map((e: any) => new Date(e.date).getTime());
    for (let i = 1; i < dates.length; i++) {
      assert.ok(dates[i - 1] >= dates[i], `expected descending order at index ${i}`);
    }
  });

  it('returns a single enchere with its bundles (200)', async () => {
    const enchere = await post('/api/encheres', { name: 'VENTE AVEC LOTS', date: '2026-07-01' });
    const enchereId = enchere.body.id;
    await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot A', starting_price: 50, number: '1' });
    await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot B', starting_price: 80, number: '2' });

    const res = await api(`/api/encheres/${enchereId}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.name, 'VENTE AVEC LOTS');
    assert.equal(res.body.bundles.length, 2);
  });

  it('returns 404 for an unknown enchere', async () => {
    const res = await api('/api/encheres/999999');
    assert.equal(res.status, 404);
    assert.equal(res.body.message, 'Enchère introuvable');
  });

  it('REGRESSION: list reports fresh participant and lot counters', async () => {
    const enchere = await post('/api/encheres', { name: 'VENTE COMPTEURS', date: '2026-07-15' });
    const client = await post('/api/clients', { name: 'Compteur Client' });
    await post(`/api/encheres/${enchere.body.id}/participants`, { clientId: client.body.id, localNumber: 1 });
    await post(`/api/encheres/${enchere.body.id}/lots`, { name: 'Lot compté', starting_price: 5, number: '1' });
    await post(`/api/encheres/${enchere.body.id}/lots`, { name: 'Lot compté 2', starting_price: 5, number: '2' });

    const res = await api('/api/encheres');
    const row = res.body.find((e: any) => e.id === enchere.body.id);
    assert.equal(row.participantAmount, 1);
    assert.equal(row.bundleAmount, 2);

    await del(`/api/clients/${client.body.id}`);
    await del(`/api/encheres/${enchere.body.id}`);
  });

  it('REGRESSION: detail carries the same counters as the list (home cards showed undefined)', async () => {
    const enchere = await post('/api/encheres', { name: 'VENTE COMPTEURS DETAIL', date: '2026-07-17' });
    const client = await post('/api/clients', { name: 'Compteur Detail Client' });
    await post(`/api/encheres/${enchere.body.id}/participants`, { clientId: client.body.id, localNumber: 1 });
    await post(`/api/encheres/${enchere.body.id}/lots`, { name: 'Lot compté', starting_price: 5, number: '1' });

    const res = await api(`/api/encheres/${enchere.body.id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.participantAmount, 1);
    assert.equal(res.body.bundleAmount, 1);

    await del(`/api/clients/${client.body.id}`);
    await del(`/api/encheres/${enchere.body.id}`);
  });

  it('REGRESSION: detail attaches the buyer (soldTo) to sold lots', async () => {
    const enchere = await post('/api/encheres', { name: 'VENTE SOLDTO', date: '2026-07-16' });
    const client = await post('/api/clients', { name: 'Adjudicataire SoldTo' });
    await post(`/api/encheres/${enchere.body.id}/participants`, { clientId: client.body.id, localNumber: 1 });
    const lot = await post(`/api/encheres/${enchere.body.id}/lots`, { name: 'Lot vendu', starting_price: 10, number: '1' });
    await post(`/api/lots/${lot.body.id}/sell`, { clientId: client.body.id, soldPrice: 42 });

    const res = await api(`/api/encheres/${enchere.body.id}`);
    const sold = res.body.bundles.find((l: any) => l.id === lot.body.id);
    assert.equal(sold.soldTo.id, client.body.id);
    // lot left sold: client cannot be deleted (guarded), enchere cascade removes the lot
    await del(`/api/encheres/${enchere.body.id}`);
  });

  it('updates an existing enchere (PUT)', async () => {
    const enchere = await post('/api/encheres', { name: 'VENTE AVANT', date: '2026-08-01', address: 'Fauillet' });
    const res = await put(`/api/encheres/${enchere.body.id}`, { name: 'VENTE APRÈS', date: '2026-08-15', address: 'Marmande' });
    assert.equal(res.status, 200);
    assert.equal(res.body.name, 'VENTE APRÈS');
    assert.equal(res.body.address, 'Marmande');
  });

  it('rejects updating an unknown enchere (404)', async () => {
    const res = await put('/api/encheres/999999', { name: 'X', date: '2026-01-01' });
    assert.equal(res.status, 404);
    assert.equal(res.body.message, 'Enchère introuvable');
  });

  it('deletes an enchere and cascades lots and participations', async () => {
    const enchere = await post('/api/encheres', { name: 'VENTE À SUPPRIMER', date: '2026-09-01' });
    const enchereId = enchere.body.id;
    const client = await post('/api/clients', { name: 'Participant Cascade' });
    await post(`/api/encheres/${enchereId}/participants`, { clientId: client.body.id, localNumber: 1 });
    await post(`/api/encheres/${enchereId}/lots`, { name: 'Lot orphelin', starting_price: 10, number: '1' });

    // Sanity: everything exists
    assert.equal((await api(`/api/encheres/${enchereId}/participants`)).body.length, 1);
    assert.equal((await api(`/api/encheres/${enchereId}`)).body.bundles.length, 1);

    const res = await del(`/api/encheres/${enchereId}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.message, 'Enchère supprimée avec succès');

    // Enchere, its lots and its participations are all gone
    assert.equal((await api(`/api/encheres/${enchereId}`)).status, 404);
    assert.deepEqual((await api(`/api/encheres/${enchereId}/participants`)).body, []);

    await del(`/api/clients/${client.body.id}`);
  });

  it('returns 404 when deleting an unknown enchere', async () => {
    const res = await del('/api/encheres/999999');
    assert.equal(res.status, 404);
    assert.equal(res.body.message, 'Enchère introuvable');
  });

  it('returns a JSON 404 for unknown /api routes (not the SPA shell)', async () => {
    const res = await api('/api/does-not-exist');
    assert.equal(res.status, 404);
    assert.equal(res.body.message, 'Ressource introuvable');
  });
});
