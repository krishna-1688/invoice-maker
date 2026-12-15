/**
 * Database logic for the invoice app. Each record is stored whole as JSON
 * (jsonb), so invoices keep their line items, payments and customer snapshot
 * exactly as the app builds them.
 */

export const COLLECTIONS = ["products", "customers", "invoices"];

const SCHEMA = [
  ...COLLECTIONS.map(
    (name) =>
      `create table if not exists ${name} (
        id text primary key,
        data jsonb not null,
        updated_at timestamptz not null default now()
      )`
  ),
  `create table if not exists settings (
    id integer primary key check (id = 1),
    data jsonb not null,
    updated_at timestamptz not null default now()
  )`,
];

export class BadRequest extends Error {}

/** One customer, product or invoice is a few KB; anything this big is a mistake, not data. */
export const RECORD_LIMIT_BYTES = 256 * 1024;

function tooBig(record) {
  return Buffer.byteLength(JSON.stringify(record), "utf8") > RECORD_LIMIT_BYTES;
}

const schemaReady = new WeakMap();

/** Creates the tables the first time a server instance talks to the database. */
export function ensureSchema(db) {
  if (!schemaReady.has(db)) {
    const ready = db.transaction(SCHEMA.map((text) => [text])).catch((error) => {
      schemaReady.delete(db);
      throw error;
    });
    schemaReady.set(db, ready);
  }
  return schemaReady.get(db);
}

function checkCollection(collection) {
  if (!COLLECTIONS.includes(collection)) throw new BadRequest("Unknown collection.");
  return collection;
}

function checkRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) throw new BadRequest("Record must be an object.");
  if (typeof record.id !== "string" || !record.id) throw new BadRequest("Record needs an id.");
  if (tooBig(record)) throw new BadRequest("This entry is too large to save.");
  return record;
}

/** Keeps only valid records, one per id (the last one wins). */
function cleanList(list) {
  if (!Array.isArray(list)) return [];
  const byId = new Map();
  for (const item of list) {
    if (item && typeof item === "object" && !Array.isArray(item) && typeof item.id === "string" && item.id) {
      if (tooBig(item)) throw new BadRequest(`The entry "${item.id}" is too large to save.`);
      byId.set(item.id, item);
    }
  }
  return [...byId.values()];
}

function cleanSettings(settings) {
  return settings && typeof settings === "object" && !Array.isArray(settings) ? settings : null;
}

/**
 * How much space the saved entries take, in bytes (stored size of every row,
 * compressed as Postgres keeps it). Unlike the database file size, this goes
 * down as soon as entries are deleted, and Postgres reuses the freed space.
 */
export async function storageUsed(db) {
  await ensureSchema(db);
  const parts = [...COLLECTIONS, "settings"].map(
    (name) => `(select coalesce(sum(pg_column_size(t.*)), 0) from ${name} t)`
  );
  const rows = await db.query(`select (${parts.join(" + ")})::bigint as bytes`);
  return Number(rows[0]?.bytes ?? 0);
}

const orderBy = "order by coalesce(data->>'createdAt', ''), id";

export async function loadAll(db) {
  await ensureSchema(db);
  const [products, customers, invoices, settings] = await db.transaction([
    [`select data from products ${orderBy}`],
    [`select data from customers ${orderBy}`],
    [`select data from invoices ${orderBy}`],
    [`select data from settings where id = 1`],
  ]);
  return {
    products: products.map((row) => row.data),
    customers: customers.map((row) => row.data),
    invoices: invoices.map((row) => row.data),
    settings: settings[0]?.data ?? null,
  };
}

export async function upsertRecord(db, collection, record) {
  checkCollection(collection);
  checkRecord(record);
  await ensureSchema(db);
  const rows = await db.query(
    `insert into ${collection} (id, data, updated_at) values ($1, $2::jsonb, now())
     on conflict (id) do update set data = excluded.data, updated_at = now()
     returning data`,
    [record.id, JSON.stringify(record)]
  );
  return rows[0].data;
}

export async function removeRecord(db, collection, id) {
  checkCollection(collection);
  if (typeof id !== "string" || !id) throw new BadRequest("Missing id.");
  await ensureSchema(db);
  await db.query(`delete from ${collection} where id = $1`, [id]);
  return id;
}

const upsertSettingsSql = `insert into settings (id, data, updated_at) values (1, $1::jsonb, now())
  on conflict (id) do update set data = excluded.data, updated_at = now()
  returning data`;

export async function saveSettings(db, settings) {
  const clean = cleanSettings(settings);
  if (!clean) throw new BadRequest("Settings must be an object.");
  await ensureSchema(db);
  const rows = await db.query(upsertSettingsSql, [JSON.stringify(clean)]);
  return rows[0].data;
}

const insertManySql = (collection, onConflict) =>
  `insert into ${collection} (id, data, updated_at)
   select x->>'id', x, now() from jsonb_array_elements($1::jsonb) as x
   ${onConflict}`;

/** Restore from a backup: everything is replaced in one all-or-nothing step. */
export async function replaceAll(db, data) {
  if (!data || typeof data !== "object") throw new BadRequest("Backup must be an object.");
  await ensureSchema(db);
  const statements = [];
  for (const collection of COLLECTIONS) {
    statements.push([`delete from ${collection}`]);
    statements.push([insertManySql(collection, ""), [JSON.stringify(cleanList(data[collection]))]]);
  }
  const settings = cleanSettings(data.settings);
  if (settings) statements.push([upsertSettingsSql, [JSON.stringify(settings)]]);
  else statements.push([`delete from settings`]);
  await db.transaction(statements);
  return loadAll(db);
}

/**
 * One-time import of data saved in a browser before the database existed.
 * Nothing is deleted: a record is added if it is new, and replaces the saved
 * one only if the browser copy was edited more recently. Saved business
 * settings are kept if there already are some.
 */
export async function importLocal(db, data) {
  if (!data || typeof data !== "object") throw new BadRequest("Import must be an object.");
  await ensureSchema(db);
  const statements = COLLECTIONS.map((collection) => [
    insertManySql(
      collection,
      `on conflict (id) do update set data = excluded.data, updated_at = now()
       where coalesce(excluded.data->>'updatedAt', '') > coalesce(${collection}.data->>'updatedAt', '')`
    ),
    [JSON.stringify(cleanList(data[collection]))],
  ]);
  const settings = cleanSettings(data.settings);
  if (settings) {
    statements.push([
      `insert into settings (id, data, updated_at) values (1, $1::jsonb, now()) on conflict (id) do nothing`,
      [JSON.stringify(settings)],
    ]);
  }
  await db.transaction(statements);
  return loadAll(db);
}
