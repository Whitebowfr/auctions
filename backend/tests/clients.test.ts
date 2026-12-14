/**
 * API tests for /api/clients
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { api, post, put, del } from './helpers.ts';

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
});
