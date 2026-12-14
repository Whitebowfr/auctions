import { Client, Participation, Enchere, Lot } from "../types.ts";
import fs from 'fs';
import path from 'path';

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(import.meta.dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');
const BACKUP_FILE = path.join(DATA_DIR, 'db.backup.json');

const DB_VERSION = 2.2;

// Keep test output clean: db.ts logs progress on every load/migration otherwise
const isTest = process.env.NODE_ENV === 'test';
const log = (...args: any[]) => { if (!isTest) console.log(...args); };

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

type ClientRow = Client & {
  created_at?: string;
};

type EnchereRow = Enchere & {
  created_at?: string;
  metadata?: string;
};

type LotRow = Lot & {
  created_at?: string;
  description?: string;
  category?: string;
  notes?: string;
  soldPrice?: number | null;
  image_url?: string;
};

type ParticipationRow = Partial<Participation> & {
  created_at?: string;
  participationId?: number;
};

interface db_tables {
  clients: ClientRow[];
  encheres: EnchereRow[];
  lots: LotRow[];
  participation: ParticipationRow[];
}

type db_row<K extends keyof db_tables> = db_tables[K][number];

interface raw_db_struct {
  version: number;
  clients: any[];
  encheres: any[];
  lots: any[];
  participation: any[];
}

interface db_struct {
  version: number;
  clients: ClientRow[];
  encheres: EnchereRow[];
  lots: LotRow[];
  participation: ParticipationRow[];
}

interface migrated_db_struct extends db_struct {
  version: number;
}

const DEFAULT_DB: raw_db_struct = {
  version: DB_VERSION,
  clients: [],
  encheres: [],
  lots: [],
  participation: []
};

let cachedMtimeMs = 0;
let cachedDb: migrated_db_struct | null = null;

const cloneRow = <T,>(row: T): T => ({ ...row });

const cloneDb = (db: db_struct): db_struct => ({
  version: db.version,
  clients: db.clients.map(cloneRow),
  encheres: db.encheres.map(cloneRow),
  lots: db.lots.map(cloneRow),
  participation: db.participation.map(cloneRow)
});

const toNumber = (value: any, fallback = 0) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
};

const getValue = (source: any, camelKey: string, snakeKey: string) => source?.[camelKey] ?? source?.[snakeKey];

const normalizeClient = (client: any): ClientRow => ({
  id: toNumber(client?.id),
  name: client?.name || '',
  email: client?.email,
  address: client?.address,
  phone: client?.phone,
  notes: client?.notes,
  created_at: client?.created_at
});

const normalizeEnchere = (enchere: any): EnchereRow => ({
  id: toNumber(enchere?.id),
  name: enchere?.name || '',
  date: enchere?.date,
  address: enchere?.address,
  managementFeeRate: enchere?.managementFeeRate,
  created_at: enchere?.created_at,
  metadata: enchere?.metadata,
});

const resolveClient = (clientValue: any, clientById: Map<number, ClientRow>) => {
  if (clientValue == null) return undefined;
  if (typeof clientValue === 'object') return normalizeClient(clientValue);
  return clientById.get(toNumber(clientValue));
};

const normalizeLot = (lot: any): LotRow => {
  // The sold amount may arrive under several names depending on the caller
  const soldValue = lot?.finalPrice ?? lot?.soldPrice ?? lot?.sold_price;
  return {
    id: toNumber(lot?.id),
    enchereId: toNumber(getValue(lot, 'enchereId', 'enchere_id')),
    name: lot?.name || '',
    number: lot?.number || String(lot?.id ?? ''),
    startingPrice: toNumber(getValue(lot, 'startingPrice', 'starting_price')),
    finalPrice: soldValue != null ? toNumber(soldValue) : undefined,
    soldToId: getValue(lot, 'soldToId', 'sold_to'),
    created_at: lot?.created_at,
    description: lot?.description,
    category: lot?.category,
    notes: lot?.notes,
    soldPrice: getValue(lot, 'soldPrice', 'sold_price') != null ? toNumber(getValue(lot, 'soldPrice', 'sold_price')) : undefined,
    image_url: lot?.image_url
  };
};

const normalizeParticipation = (participation: any, clientById: Map<number, ClientRow>): ParticipationRow => {
  const client = resolveClient(getValue(participation, 'client', 'client'), clientById) || clientById.get(toNumber(getValue(participation, 'clientId', 'client_id')));
  return {
    id: toNumber(participation?.id),
    enchereId: toNumber(getValue(participation, 'enchereId', 'enchere_id')),
    clientId: client?.id,
    client: client || normalizeClient(getValue(participation, 'client', 'client')),
    localNumber: toNumber(getValue(participation, 'localNumber', 'local_number')),
    paid: participation?.paid,
    created_at: participation?.created_at,
    participationId: toNumber(getValue(participation, 'participationId', 'participation_id') ?? 0) || undefined
  };
};

const ensureProperDatabase = (db: db_struct): db_struct => {
  // Denormalized counters so list views don't need to load every lot/participation
  db.encheres.forEach(enchere => {
    enchere.participantAmount = db.participation.filter(p => p.enchereId === enchere.id).length;
    enchere.bundleAmount = db.lots.filter(l => l.enchereId === enchere.id).length;
  });

  return db;
};

const normalizeDb = (data: raw_db_struct): db_struct => {
  const clients = (data.clients || []).map(normalizeClient);
  const clientById = new Map<number, ClientRow>(clients.map(client => [client.id, client]));

  return ensureProperDatabase({
    version: data.version ?? DB_VERSION,
    clients,
    encheres: (data.encheres || []).map(normalizeEnchere),
    lots: (data.lots || []).map(lot => normalizeLot(lot)),
    participation: (data.participation || []).map(participation => normalizeParticipation(participation, clientById))
  });
};

const needsMigration = (version: number | undefined) => version !== DB_VERSION;

const cloneFileAsBackup = (sourceFile: string = DATA_FILE, backupFile: string = BACKUP_FILE) => {
  if (!fs.existsSync(sourceFile)) {
    return false;
  }

  fs.copyFileSync(sourceFile, backupFile);
  return true;
};

const readBackupDb = (): raw_db_struct => {
  const raw = fs.readFileSync(BACKUP_FILE, 'utf8');
  return JSON.parse(raw || JSON.stringify(DEFAULT_DB)) as raw_db_struct;
};

const writeBackupDb = (db: db_struct) => {
  fs.writeFileSync(BACKUP_FILE, JSON.stringify(db, null, 2));
};

/** Recreates missing data files from the defaults. */
const ensureDataFiles = () => {
  if (!fs.existsSync(DATA_FILE)) {
    log("Database missing, recreating...");
    fs.writeFileSync(DATA_FILE, JSON.stringify(DEFAULT_DB, null, 2));
  }

  if (!fs.existsSync(BACKUP_FILE)) {
    log("Backup file not found, recreating...");
    if (!cloneFileAsBackup()) {
      writeBackupDb(DEFAULT_DB);
    }
  }
};

/**
 * Returns the in-memory cache, (re)loading and migrating from disk only when
 * the file changed since the last read. The returned object is shared between
 * callers: never mutate it (use loadData() for a private copy).
 */
const loadDbInternal = (): migrated_db_struct => {
  try {
    ensureDataFiles();
    const stats = fs.statSync(BACKUP_FILE);
    if (cachedDb && cachedMtimeMs === stats.mtimeMs) {
      return cachedDb;
    }

    const raw = readBackupDb();
    if (needsMigration(raw.version)) {
      log(`Migrating DB from version ${raw.version} to ${DB_VERSION}`);
      cachedDb = { ...normalizeDb(raw), version: DB_VERSION } as migrated_db_struct;
      writeBackupDb(cachedDb);
    } else {
      log("Found DB with version" + raw.version);
      cachedDb = raw as migrated_db_struct;
    }
    cachedMtimeMs = fs.statSync(BACKUP_FILE).mtimeMs;
    return cachedDb;
  } catch (e: any) {
    console.error('Failed to read DB backup, recreating:', e.message);
    cachedDb = { ...normalizeDb(DEFAULT_DB), version: DB_VERSION } as migrated_db_struct;
    writeBackupDb(cachedDb);
    cachedMtimeMs = fs.statSync(BACKUP_FILE).mtimeMs;
    return cachedDb;
  }
};

const loadData = (): db_struct => cloneDb(loadDbInternal());

/**
 * Persists `data` and adopts it as the new in-memory cache.
 * The caller must not use or mutate `data` afterwards.
 */
const saveData = (data: db_struct) => {
  const migrated: migrated_db_struct = { ...data, version: DB_VERSION };
  writeBackupDb(migrated);
  cachedDb = migrated;
  cachedMtimeMs = fs.statSync(BACKUP_FILE).mtimeMs;
};

// reduce() instead of Math.max(...spread): huge tables can't blow the call stack
const nextId = (items: { id?: number }[]) => {
  if (!items || items.length === 0) return 1;
  return items.reduce((max, item) => Math.max(max, item.id || 0), 0) + 1;
};

// --- Reads: served from the in-memory cache, cloning only the requested rows ---

const getAll = <K extends keyof db_tables>(table: K): db_tables[K] => {
  return (loadDbInternal()[table] || []).map(cloneRow) as db_tables[K];
};

const getById = <K extends keyof db_tables>(table: K, id: number): db_row<K> | undefined => {
  const row = (loadDbInternal()[table] || []).find(i => i.id === Number(id));
  return row ? cloneRow(row) as db_row<K> : undefined;
};

const findBy = <K extends keyof db_tables>(table: K, field: string, value: any) => {
  return (loadDbInternal()[table] || [])
    .filter(i => (i as Record<string, any>)[field] == value)
    .map(cloneRow);
};

// --- Writes: one load, one clone, one disk write per operation ---

const normalizeRecord = (table: keyof db_tables, record: any, clientById: Map<number, ClientRow>) => {
  if (table === 'clients') return normalizeClient(record);
  if (table === 'encheres') return normalizeEnchere(record);
  if (table === 'lots') return normalizeLot(record);
  return normalizeParticipation(record, clientById);
};

const insert = <K extends keyof db_tables>(table: K, obj: any): db_row<K> => {
  const db = loadData();
  const items: any[] = db[table];
  let id: number;

  if (obj && obj.id !== undefined && obj.id !== null) {
    const requested = Number(obj.id);
    id = items.some(i => i.id === requested) ? nextId(items) : requested;
  } else {
    id = nextId(items);
  }

  const clientById = new Map(db.clients.map(client => [client.id, client]));
  const record = normalizeRecord(table, { ...obj, id, created_at: new Date().toISOString() }, clientById);

  items.push(record as db_row<K>);
  saveData(db);
  return cloneRow(record) as db_row<K>;
};

const update = <K extends keyof db_tables>(table: K, id: number, updates: any): db_row<K> | null => {
  const db = loadData();
  const items: any[] = db[table];
  const idx = items.findIndex(i => i.id === Number(id));
  if (idx === -1) return null;

  const clientById = new Map(db.clients.map(client => [client.id, client]));
  items[idx] = normalizeRecord(table, { ...items[idx], ...updates, id: Number(id) }, clientById) as db_row<K>;

  saveData(db);
  return cloneRow(items[idx]) as db_row<K>;
};

const remove = <K extends keyof db_tables>(table: K, id: number) => {
  const db = loadData();
  const items: any[] = db[table];
  const idx = items.findIndex(i => i.id === Number(id));
  if (idx === -1) return false;
  items.splice(idx, 1);
  saveData(db);
  return true;
};

/** Removes every row matching `predicate` in a single load/write. Returns how many were removed. */
const removeWhere = <K extends keyof db_tables>(table: K, predicate: (row: db_row<K>) => boolean) => {
  const db = loadData();
  const items = db[table];
  const kept = items.filter(i => !predicate(i));
  const removed = items.length - kept.length;
  if (removed === 0) return 0;
  (db as any)[table] = kept;
  saveData(db);
  return removed;
};

export default {
  loadData,
  saveData,
  cloneFileAsBackup,
  getAll,
  getById,
  findBy,
  insert,
  update,
  remove,
  removeWhere,
  DATA_FILE,
  BACKUP_FILE
};
