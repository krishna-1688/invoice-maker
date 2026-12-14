/**
 * Data access layer.
 *
 * Every method is async so the UI never depends on how data is stored. Today it
 * persists to localStorage. To move to Supabase later, re-implement these same
 * functions with supabase-js calls and the rest of the app will not change.
 */

const STORAGE_KEY = "honeycakes.invoice.v1";
const SIMULATED_LATENCY_MS = 0;

export const DEFAULT_SETTINGS = {
  businessName: "Honey Cakes",
  address: "West KK Nagar, Chennai",
  phone: "",
  email: "",
  upiId: "",
  invoicePrefix: "HC",
  footerNote: "Thank you for your business!",
};

const EMPTY_DB = {
  version: 1,
  products: [],
  customers: [],
  invoices: [],
  settings: DEFAULT_SETTINGS,
};

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readRaw() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(EMPTY_DB);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(EMPTY_DB),
      ...parsed,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
    };
  } catch (error) {
    // Corrupted data should never crash the app. Keep a backup and start fresh.
    console.error("Could not read saved data, starting fresh.", error);
    try {
      window.localStorage.setItem(`${STORAGE_KEY}.backup-${Date.now()}`, window.localStorage.getItem(STORAGE_KEY));
    } catch {
      /* ignore quota errors while backing up */
    }
    return structuredClone(EMPTY_DB);
  }
}

function writeRaw(db) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (error) {
    console.error("Saving failed", error);
    throw new Error("Could not save. Your browser storage may be full.");
  }
}

async function withLatency(fn) {
  if (SIMULATED_LATENCY_MS) await delay(SIMULATED_LATENCY_MS);
  return fn();
}

export const storage = {
  /** Loads the whole database. */
  load() {
    return withLatency(() => readRaw());
  },

  /** Inserts or updates one record in a collection ("products" | "customers" | "invoices"). */
  upsert(collection, record) {
    return withLatency(() => {
      const db = readRaw();
      const index = db[collection].findIndex((item) => item.id === record.id);
      if (index >= 0) db[collection][index] = record;
      else db[collection].push(record);
      writeRaw(db);
      return record;
    });
  },

  /** Removes one record from a collection by id. */
  remove(collection, id) {
    return withLatency(() => {
      const db = readRaw();
      db[collection] = db[collection].filter((item) => item.id !== id);
      writeRaw(db);
      return id;
    });
  },

  /** Replaces the whole database (used by backup restore). Input must already be validated. */
  replaceAll(data) {
    return withLatency(() => {
      const db = {
        ...structuredClone(EMPTY_DB),
        products: Array.isArray(data.products) ? data.products : [],
        customers: Array.isArray(data.customers) ? data.customers : [],
        invoices: Array.isArray(data.invoices) ? data.invoices : [],
        settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) },
      };
      writeRaw(db);
      return db;
    });
  },

  /** Replaces the business settings. */
  saveSettings(settings) {
    return withLatency(() => {
      const db = readRaw();
      db.settings = { ...DEFAULT_SETTINGS, ...settings };
      writeRaw(db);
      return db.settings;
    });
  },
};
