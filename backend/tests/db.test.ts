/**
 * Unit tests for the db module (no HTTP).
 * Runs against an isolated temp DATA_DIR set before import.
 */
import { mkdtempSync } from 'fs';
import { readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const dataDir = mkdtempSync(path.join(tmpdir(), 'encheres-db-unit-'));
process.env.DATA_DIR = dataDir;
process.env.NODE_ENV = 'test';

const db = (await import('../db.ts')).default;

describe('db module', () => {
  it('assigns sequential ids on insert', () => {
    const first = db.insert('clients', { name: 'Client Un' });
    const second = db.insert('clients', { name: 'Client Deux' });
    assert.equal(first.id, 1);
    assert.equal(second.id, 2);
  });

  it('honours an explicit free id, but never collides', () => {
    const explicit = db.insert('clients', { id: 50, name: 'Client Cinquante' });
    assert.equal(explicit.id, 50);

    const collision = db.insert('clients', { id: 50, name: 'Client Conflit' });
    assert.notEqual(collision.id, 50, 'should fall back to the next free id');
  });

  it('reads back with getById', () => {
    const found = db.getById('clients', 50);
    assert.ok(found);
    assert.equal(found.name, 'Client Cinquante');
  });

  it('getAll returns copies (mutating the result does not corrupt the store)', () => {
    const clients = db.getAll('clients');
    clients.push({ id: 9999, name: 'Intrus' } as any);
    assert.ok(!db.getAll('clients').some(c => c.id === 9999));
  });

  it('normalizes snake_case lot payloads', () => {
    const lot = db.insert('lots', {
      enchere_id: 1,
      name: 'Lot legacy',
      starting_price: 75,
      sold_price: 120,
      number: '9bis',
    } as any);
    assert.equal(lot.enchereId, 1);
    assert.equal(lot.startingPrice, 75);
    assert.equal(lot.finalPrice, 120);
    assert.equal(lot.number, '9bis');
  });

  it('updates in place and keeps the id immutable', () => {
    const client = db.insert('clients', { name: 'Client Modifiable' });
    const updated = db.update('clients', client.id, { name: 'Client Modifié', id: 12345 });
    assert.equal(updated!.id, client.id, 'id must not change');
    assert.equal(updated!.name, 'Client Modifié');
    assert.equal(db.update('clients', 999999, { name: 'X' }), null);
  });

  it('removes rows and reports missing ids', () => {
    const client = db.insert('clients', { name: 'Client Éphémère' });
    assert.equal(db.remove('clients', client.id), true);
    assert.equal(db.remove('clients', client.id), false);
    assert.equal(db.getById('clients', client.id), undefined);
  });

  it('persists data across loadData calls', () => {
    db.insert('clients', { name: 'Client Persistant' });
    const reloaded = db.loadData();
    assert.ok(reloaded.clients.some(c => c.name === 'Client Persistant'));
  });

  it('REGRESSION: participation notes (they used to be dropped by normalize)', () => {
    const enchere = db.insert('encheres', { name: 'VENTE NOTES', date: '2026-01-01' });
    const client = db.insert('clients', { name: 'Client Notes' });
    const participation = db.insert('participation', { enchereId: enchere.id, clientId: client.id, localNumber: 1, notes: 'VIP' });
    assert.equal(db.getById('participation', participation.id!)?.notes, 'VIP');
  });

  it('REGRESSION: participation rows store clientId only, never an embedded client copy', () => {
    const enchere = db.insert('encheres', { name: 'VENTE STOCKAGE', date: '2026-01-01' });
    const client = db.insert('clients', { name: 'Client Stockage' });
    db.insert('participation', { enchereId: enchere.id, clientId: client.id, localNumber: 1 });
    const stored = JSON.parse(readFileSync(db.BACKUP_FILE, 'utf8'));
    const row = stored.participation.find((p: any) => p.enchereId === enchere.id);
    assert.equal(row.clientId, client.id);
    assert.equal('client' in row, false, 'the embedded client copy must not be stored');
  });

  it('REGRESSION: the participation client follows the clients table, not a stale copy', () => {
    const enchere = db.insert('encheres', { name: 'VENTE FRAIS', date: '2026-01-01' });
    const client = db.insert('clients', { name: 'Avant Modification', phone: '0600000000' });
    db.insert('participation', { enchereId: enchere.id, clientId: client.id, localNumber: 2 });
    db.update('clients', client.id, { name: 'Apres Modification', phone: '0611111111' });
    const p = db.getAll('participation').find(x => x.enchereId === enchere.id)!;
    assert.equal(p.client?.name, 'Apres Modification');
    assert.equal(p.client?.phone, '0611111111');
  });

  it('REGRESSION: a corrupted store throws instead of being replaced by empty defaults', () => {
    db.insert('clients', { name: 'Client Avant Panne' });
    writeFileSync(db.BACKUP_FILE, '{ ceci n est pas du JSON');

    assert.throws(() => db.loadData());
    // The damaged file must stay on disk so it can be recovered by hand
    assert.equal(readFileSync(db.BACKUP_FILE, 'utf8'), '{ ceci n est pas du JSON');
  });
});
