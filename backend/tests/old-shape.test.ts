/**
 * Regression tests for old-shaped rows sitting in a store that already
 * carries the current version number (the version check alone used to skip
 * normalization: missing managementFeeRate showed "undefined%" on bills,
 * legacy boolean `paid` showed "Non payé" on participants who bought nothing).
 * Runs in its own process with its own DATA_DIR, like every test file here.
 */
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const dataDir = mkdtempSync(path.join(tmpdir(), 'encheres-old-shape-'));
process.env.DATA_DIR = dataDir;
process.env.NODE_ENV = 'test';

// Current version, old-shaped rows: this is what legacy installs really hold
writeFileSync(path.join(dataDir, 'db.backup.json'), JSON.stringify({
  version: 2.3,
  clients: [{ id: 1, name: 'Client Vieux', email: '', phone: '', address: '' }],
  encheres: [{ id: 1, name: 'VENTE ANCIENNE', date: '2026-02-01', address: 'Marmande' }],
  lots: [{ id: 1, enchereId: 1, name: 'Lot', number: '1', startingPrice: 100, finalPrice: 100, soldToId: 1, soldPrice: 100 }],
  participation: [
    // row 1 carries a stale embedded client copy on purpose: the clients table wins
    { id: 1, enchereId: 1, clientId: 1, localNumber: 1, paid: false, client: { id: 1, name: 'Nom Integre Perime' } },
    { id: 2, enchereId: 1, clientId: 1, localNumber: 2, paid: true },
    { id: 3, enchereId: 1, clientId: 1, localNumber: 3, paid: 2 }
  ]
}));

const db = (await import('../db.ts')).default;

describe('old-shaped rows at the current version', () => {
  it('fills in managementFeeRate so bills never compute with undefined', () => {
    const enchere = db.loadData().encheres[0];
    assert.equal(enchere.managementFeeRate, 11.9);
  });

  it('maps legacy boolean paid to the enum', () => {
    const parts = db.loadData().participation;
    assert.equal(parts.find(p => p.id === 1)!.paid, null, 'false = no bill');
    assert.equal(parts.find(p => p.id === 2)!.paid, 1, 'true = Paid');
    assert.equal(parts.find(p => p.id === 3)!.paid, 2, 'enum values are kept');
  });

  it('keeps the lot finalPrice', () => {
    assert.equal(db.loadData().lots[0].finalPrice, 100);
  });

  it('ignores a stale embedded client copy in favour of the clients table', () => {
    const parts = db.loadData().participation;
    assert.equal(parts.find(p => p.id === 1)!.client?.name, 'Client Vieux');
  });
});