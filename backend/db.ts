import { Client, Participation, Enchere, Lot, PaymentStatus } from "../types.ts";
import fs from 'fs';
import path from 'path';

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(import.meta.dirname, 'data');
// Legacy installs keep their data in db.json (written by the old JS backend).
// db.backup.json is the current store.
const DATA_FILE = path.join(DATA_DIR, 'db.json');
const BACKUP_FILE = path.join(DATA_DIR, 'db.backup.json');

// 2.3: participation rows store clientId only; the embedded client copy is
// resolved from the clients table on load and stripped on write (it went stale
// whenever a client was edited). Bumping rewrites existing stores once.
const DB_VERSION = 2.3;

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
  managementFeeRate: enchere?.managementFeeRate ?? 11.9,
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
    image_url: lot?.image_url
  };
};

const normalizeParticipation = (participation: any, clientById: Map<number, ClientRow>): ParticipationRow => {
  // The clients table is the source of truth; an embedded copy is only a
  // fallback for rows that predate clientId references. The resolved client is
  // attached at read time (withResolvedClient), never stored.
  const clientIdValue = toNumber(getValue(participation, 'clientId', 'client_id'));
  const client = clientById.get(clientIdValue) || resolveClient(participation?.client, clientById);
  const localNumberValue = getValue(participation, 'localNumber', 'local_number');
  // Legacy stores kept a boolean: true = paid, false = no bill was issued
  const paidValue = participation?.paid;
  return {
    id: toNumber(participation?.id),
    enchereId: toNumber(getValue(participation, 'enchereId', 'enchere_id')),
    clientId: client?.id,
    // Keep null/absent as absent: toNumber(null) would store 0 and collide
    localNumber: localNumberValue == null ? undefined : toNumber(localNumberValue),
    notes: participation?.notes,
    paid: paidValue === true ? PaymentStatus.Paid : paidValue === false ? null : paidValue,
    created_at: participation?.created_at,
    participationId: toNumber(getValue(participation, 'participationId', 'participation_id') ?? 0) || undefined
  };
};

// Read shape: participation rows carry the client resolved from the clients
// table, so callers always see current data and the cache never holds copies
const withResolvedClient = (rows: ParticipationRow[], db: db_struct): ParticipationRow[] => {
  const clientById = new Map(db.clients.map(client => [client.id, client]));
  return rows.map(p => ({ ...p, client: p.clientId != null ? clientById.get(p.clientId) : undefined }));
};

const normalizeDb = (data: raw_db_struct): db_struct => {
  const clients = (data.clients || []).map(normalizeClient);
  const clientById = new Map<number, ClientRow>(clients.map(client => [client.id, client]));

  return {
    version: data.version ?? DB_VERSION,
    clients,
    encheres: (data.encheres || []).map(normalizeEnchere),
    lots: (data.lots || []).map(lot => normalizeLot(lot)),
    participation: (data.participation || []).map(participation => normalizeParticipation(participation, clientById))
  };
};

const needsMigration = (version: number | undefined) => version !== DB_VERSION;

const readBackupDb = (): raw_db_struct => {
  const raw = fs.readFileSync(BACKUP_FILE, 'utf8');
  return JSON.parse(raw || JSON.stringify(DEFAULT_DB)) as raw_db_struct;
};

// Storage shape: participation rows reference clients by id only. The `client`
// object on in-memory rows is resolved at load and must never be written back,
// or it goes stale as soon as a client is edited.
const toStorage = (db: db_struct): db_struct => ({
  ...db,
  participation: db.participation.map(({ client, ...rest }) => rest)
});

const writeBackupDb = (db: db_struct) => {
  // Atomic write + fsync: a crash mid-write, or a power loss after the rename,
  // must never leave a truncated store behind
  const tmpFile = `${BACKUP_FILE}.tmp`;
  const fd = fs.openSync(tmpFile, 'w');
  try {
    fs.writeFileSync(fd, JSON.stringify(toStorage(db), null, 2));
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpFile, BACKUP_FILE);
};

/** Boots the store: legacy installs keep data in db.json, which is adopted as the store once. */
const ensureDataFiles = () => {
  if (!fs.existsSync(BACKUP_FILE)) {
    if (fs.existsSync(DATA_FILE)) {
      // One-way adoption: the legacy file is renamed so a lost store can never
      // re-adopt stale v1 data over the real one
      log("Adopting legacy db.json as the database file...");
      fs.copyFileSync(DATA_FILE, BACKUP_FILE);
      fs.renameSync(DATA_FILE, path.join(DATA_DIR, 'db.legacy.json'));
    } else {
      log("Database file not found, recreating...");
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
    // Normalize on every load: a file can carry the current version number but
    // still hold old-shaped rows (missing managementFeeRate, boolean paid, ...)
    const migrating = needsMigration(raw.version);
    if (migrating) log(`Migrating DB from version ${raw.version} to ${DB_VERSION}`);
    cachedDb = { ...normalizeDb(raw), version: DB_VERSION } as migrated_db_struct;
    // Rewrite the file only when the version changed; old-shaped rows at the
    // current version are healed in memory and land on disk with the next write
    if (migrating) writeBackupDb(cachedDb);
    cachedMtimeMs = fs.statSync(BACKUP_FILE).mtimeMs;
    return cachedDb;
  } catch (e) {
    // Never overwrite the store on a read failure: a corrupted file must stay
    // recoverable by hand instead of being silently replaced by empty defaults.
    console.error('Failed to read database file:', e);
    throw e;
  }
};

const loadData = (): db_struct => {
  const db = cloneDb(loadDbInternal());
  db.participation = withResolvedClient(db.participation, db);
  return db;
};

/**
 * Persists `data` and adopts it as the new in-memory cache.
 * The caller must not use or mutate `data` afterwards.
 */
const saveData = (data: db_struct) => {
  const migrated: migrated_db_struct = { ...data, version: DB_VERSION };
  writeBackupDb(migrated);
  // The cache keeps the storage shape: resolved clients are attached at read time
  cachedDb = toStorage(migrated) as migrated_db_struct;
  cachedMtimeMs = fs.statSync(BACKUP_FILE).mtimeMs;
};

// reduce() instead of Math.max(...spread): huge tables can't blow the call stack
const nextId = (items: { id?: number }[]) => {
  if (!items || items.length === 0) return 1;
  return items.reduce((max, item) => Math.max(max, item.id || 0), 0) + 1;
};

// --- Reads: served from the in-memory cache, cloning only the requested rows ---

const getAll = <K extends keyof db_tables>(table: K): db_tables[K] => {
  const db = loadDbInternal();
  const rows = db[table] || [];
  return (table === 'participation'
    ? withResolvedClient(rows as ParticipationRow[], db)
    : rows.map(cloneRow)) as db_tables[K];
};

const getById = <K extends keyof db_tables>(table: K, id: number): db_row<K> | undefined => {
  const db = loadDbInternal();
  if (table === 'participation') {
    return withResolvedClient(db.participation || [], db).find(i => i.id === Number(id)) as db_row<K> | undefined;
  }
  const row = (db[table] || []).find(i => i.id === Number(id));
  return row ? cloneRow(row) as db_row<K> : undefined;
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
  // API responses carry the resolved client; the stored row stays id-only
  const resolved = table === 'participation'
    ? withResolvedClient([record as ParticipationRow], db)[0]
    : cloneRow(record);
  return resolved as db_row<K>;
};

const update = <K extends keyof db_tables>(table: K, id: number, updates: any): db_row<K> | null => {
  const db = loadData();
  const items: any[] = db[table];
  const idx = items.findIndex(i => i.id === Number(id));
  if (idx === -1) return null;

  const clientById = new Map(db.clients.map(client => [client.id, client]));
  items[idx] = normalizeRecord(table, { ...items[idx], ...updates, id: Number(id) }, clientById) as db_row<K>;

  saveData(db);
  const resolved = table === 'participation'
    ? withResolvedClient([items[idx] as ParticipationRow], db)[0]
    : cloneRow(items[idx]);
  return resolved as db_row<K>;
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

export default {
  loadData,
  saveData,
  getAll,
  getById,
  insert,
  update,
  remove,
  BACKUP_FILE
};
