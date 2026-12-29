/**
 * API tests for /api/clients
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { api, post, put, del, baseUrl } from './helpers.ts';

describe('Clients API', () => {
  let aliceId: number;
  let bobId: number;

  before(async () => {
    const alice = await post('/api/clients', { name: 'Alice Martin', email: 'alice@example.fr', phone: '0601020304' });
    aliceId = alice.body.id;
    const bob = await post('/api/clients', { name: 'Bob Dupont', email: 'bob@example.fr' });
    bobId = bob.body.id;
  });

  it('rejects creation without a name (400, French message)', async () => {
    const res = await post('/api/clients', { email: 'x@example.fr' });
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'Le nom est requis');
  });

  it('creates a client and assigns an id (201)', async () => {
    assert.ok(aliceId > 0);
    const res = await api(`/api/clients/${aliceId}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.name, 'Alice Martin');
    assert.equal(res.body.email, 'alice@example.fr');
  });

  it('rejects duplicate names case-insensitively (409)', async () => {
    const res = await post('/api/clients', { name: 'ALICE MARTIN' });
    assert.equal(res.status, 409);
    assert.equal(res.body.message, 'Un client porte déjà ce nom');
  });

  it('rejects a rename colliding with another client (409), allows keeping its own name', async () => {
    const other = await post('/api/clients', { name: 'Renommable' });
    assert.equal(other.status, 201);

    // case-insensitive collision with Alice
    const clash = await put(`/api/clients/${other.body.id}`, { name: 'alice martin' });
    assert.equal(clash.status, 409);

    // renaming a client to its own (differently cased) name is not a collision
    const self = await put(`/api/clients/${aliceId}`, { name: 'ALICE MARTIN' });
    assert.equal(self.status, 200);
    assert.equal(self.body.name, 'ALICE MARTIN');
  });

  it('lists clients sorted by name', async () => {
    const res = await api('/api/clients');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body));
    const names = res.body.map((c: any) => c.name);
    const sorted = [...names].sort((a, b) => a.localeCompare(b));
    assert.deepEqual(names, sorted);
  });

  it('returns 404 for an unknown client', async () => {
    const res = await api('/api/clients/999999');
    assert.equal(res.status, 404);
    assert.equal(res.body.message, 'Client introuvable');
  });

  it('updates an existing client (PUT)', async () => {
    const res = await put(`/api/clients/${bobId}`, { name: 'Bob Dupont', email: 'bob.new@example.fr', phone: '0708091011', address: '10 rue des Lilas\n47000 Agen' });
    assert.equal(res.status, 200);
    assert.equal(res.body.email, 'bob.new@example.fr');
    assert.equal(res.body.address, '10 rue des Lilas\n47000 Agen');
    // Persisted?
    const reread = await api(`/api/clients/${bobId}`);
    assert.equal(reread.body.email, 'bob.new@example.fr');
  });

  it('rejects updating an unknown client (404)', async () => {
    const res = await put('/api/clients/999999', { name: 'Nobody' });
    assert.equal(res.status, 404);
    assert.equal(res.body.message, 'Client introuvable');
  });

  it('REGRESSION: persists notes on create and update', async () => {
    const created = await post('/api/clients', { name: 'Client Notes', notes: 'Première note' });
    assert.equal(created.status, 201);
    assert.equal(created.body.notes, 'Première note');

    const updated = await put(`/api/clients/${created.body.id}`, { name: 'Client Notes', notes: 'Note modifiée' });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.notes, 'Note modifiée');
    const reread = await api(`/api/clients/${created.body.id}`);
    assert.equal(reread.body.notes, 'Note modifiée', 'notes must not be dropped on save');
  });

  it('rejects a malformed JSON body with 400 (not 500)', async () => {
    const res = await fetch(`${baseUrl}/api/clients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"name":'
    });
    assert.equal(res.status, 400);
  });

  it('rejects update without a name (400)', async () => {
    const res = await put(`/api/clients/${bobId}`, { email: 'x@example.fr' });
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'Le nom est requis');
  });

  it('deletes a client and cascades its participations', async () => {
    // Set up: enchere + client + participation
    const enchere = await post('/api/encheres', { name: 'VENTE TEST CLIENTS', date: '2026-06-01', address: 'Marmande' });
    const enchereId = enchere.body.id;
    const client = await post('/api/clients', { name: 'Client À Supprimer' });
    await post(`/api/encheres/${enchereId}/participants`, { clientId: client.body.id, localNumber: 1 });

    const before = await api(`/api/encheres/${enchereId}/participants`);
    assert.equal(before.body.length, 1);

    const res = await del(`/api/clients/${client.body.id}`);
    assert.equal(res.status, 200);
    assert.match(res.body.message, /supprim/i);

    // Client gone
    const gone = await api(`/api/clients/${client.body.id}`);
    assert.equal(gone.status, 404);
    // Participation cascaded
    const after = await api(`/api/encheres/${enchereId}/participants`);
    assert.equal(after.body.length, 0);

    await del(`/api/encheres/${enchereId}`);
  });

  it('returns 404 when deleting an unknown client', async () => {
    const res = await del('/api/clients/999999');
    assert.equal(res.status, 404);
    assert.equal(res.body.message, 'Client introuvable');
  });

  it('REGRESSION: refuses to delete a client with adjudged lots (400)', async () => {
    const enchere = await post('/api/encheres', { name: 'VENTE GARDE CLIENT', date: '2026-06-02' });
    const client = await post('/api/clients', { name: 'Client Adjudicataire' });
    await post(`/api/encheres/${enchere.body.id}/participants`, { clientId: client.body.id, localNumber: 1 });
    const lot = await post(`/api/encheres/${enchere.body.id}/lots`, { name: 'Lot adjugé', starting_price: 10, number: '1' });
    await post(`/api/lots/${lot.body.id}/sell`, { clientId: client.body.id, soldPrice: 100 });

    const res = await del(`/api/clients/${client.body.id}`);
    assert.equal(res.status, 400);
    assert.match(res.body.message, /lots adjugés/);

    await del(`/api/encheres/${enchere.body.id}`);
  });

  it('REGRESSION: summary endpoint reports per-client stats', async () => {
    const enchere = await post('/api/encheres', { name: 'VENTE SUMMARY', date: '2026-06-03' });
    const client = await post('/api/clients', { name: 'Client Summary' });
    await post(`/api/encheres/${enchere.body.id}/participants`, { clientId: client.body.id, localNumber: 4 });
    const lot = await post(`/api/encheres/${enchere.body.id}/lots`, { name: 'Lot summary', starting_price: 10, number: '1' });
    await post(`/api/lots/${lot.body.id}/sell`, { clientId: client.body.id, soldPrice: 250 });

    const res = await api('/api/clients/summary');
    assert.equal(res.status, 200);
    const row = res.body.find((s: any) => s.clientId === client.body.id);
    assert.equal(row.participationCount, 1);
    assert.equal(row.purchaseCount, 1);
    assert.equal(row.totalSpent, 250);
    assert.deepEqual(row.participations, [{ enchereId: enchere.body.id, localNumber: 4 }]);
    assert.equal(row.purchases.length, 1);

    await del(`/api/encheres/${enchere.body.id}`);
  });
});
