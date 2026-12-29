/**
 * Regression tests for the v1 -> v2.3 migration path used by legacy installs
 * (the old JS backend wrote its data to db.json, snake_case, no camelCase).
 * Runs in its own process with its own DATA_DIR, like every test file here.
 */
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const dataDir = mkdtempSync(path.join(tmpdir(), 'encheres-migration-'));
process.env.DATA_DIR = dataDir;
process.env.NODE_ENV = 'test';

// A legacy v1 store: snake_case fields, participation without a nested client
writeFileSync(path.join(dataDir, 'db.json'), JSON.stringify({
  version: 1,
  clients: [{ id: 1, name: 'Legacy Client', email: 'legacy@example.fr', phone: '', address: 'chez lui', created_at: '2026-01-01T00:00:00.000Z' }],
  encheres: [{ id: 1, name: 'VENTE LEGACY', date: '2026-02-01', address: 'Marmande', created_at: '2026-01-01T00:00:00.000Z' }],
  lots: [{ id: 1, enchere_id: 1, name: 'Lot legacy', number: '9bis', starting_price: 120, sold_price: 200, sold_to: 1, created_at: '2026-01-02T00:00:00.000Z' }],
  participation: [{ id: 1, enchere_id: 1, client_id: 1, local_number: 2, paid: true, created_at: '2026-01-02T00:00:00.000Z' }]
}));

const db = (await import('../db.ts')).default;

describe('legacy v1 adoption and migration', () => {
  it('adopts db.json as the store and migrates it to the current version', () => {
    const loaded = db.loadData();
    assert.equal(loaded.version, 2.3);

    assert.equal(loaded.clients.length, 1);
    assert.equal(loaded.clients[0].name, 'Legacy Client');
    assert.equal(loaded.clients[0].email, 'legacy@example.fr');

    const lot = loaded.lots[0];
    assert.equal(lot.enchereId, 1, 'enchere_id -> enchereId');
    assert.equal(lot.startingPrice, 120, 'starting_price -> startingPrice');
    assert.equal(lot.finalPrice, 200, 'sold_price -> finalPrice');
    assert.equal(lot.soldToId, 1, 'sold_to -> soldToId');
    assert.equal(lot.number, '9bis');

    const participation = loaded.participation[0];
    assert.equal(participation.enchereId, 1);
    assert.equal(participation.client?.id, 1, 'client_id resolved to the client row');
    assert.equal(participation.client?.name, 'Legacy Client');
    assert.equal(participation.localNumber, 2, 'local_number -> localNumber');
    assert.equal(participation.paid, 1, 'legacy boolean true -> PaymentStatus.Paid');
  });

  it('renames the legacy file so it can never be re-adopted over the real store', () => {
    assert.ok(!existsSync(path.join(dataDir, 'db.json')), 'db.json must be gone');
    assert.ok(existsSync(path.join(dataDir, 'db.legacy.json')), 'legacy copy kept for safety');
    const store = JSON.parse(readFileSync(db.BACKUP_FILE, 'utf8'));
    assert.equal(store.version, 2.3, 'the store on disk is migrated');
  });

  it('writes land in the migrated store', () => {
    db.insert('clients', { name: 'Post Migration' });
    assert.ok(db.getAll('clients').some(c => c.name === 'Post Migration'));
    const legacy = JSON.parse(readFileSync(path.join(dataDir, 'db.legacy.json'), 'utf8'));
    assert.equal(legacy.clients.length, 1, 'legacy file untouched');
  });
});