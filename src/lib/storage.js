/**
 * Data access layer.
 *
 * Every method is async so the UI never depends on how data is stored. Data
 * lives in a Neon Postgres database behind the /api/db function, so it is the
 * same on every device. The database password stays on the server; the browser
 * only sends the shop passcode.
 *
 * Data saved in this browser before the database existed is copied up once,
 * the first time the app loads, and the browser copy is left in place.
 */

const LOCAL_KEY = "honeycakes.invoice.v1";
const IMPORTED_KEY = "honeycakes.invoice.v1.copiedToDatabase";
const PASSCODE_KEY = "honeycakes.passcode";
const API_URL = "/api/db";

export const DEFAULT_SETTINGS = {
  businessName: "Honey Cakes",
  address: "West KK Nagar, Chennai",
  phone: "",
  email: "",
  upiId: "",
  invoicePrefix: "HC",
  footerNote: "Thank you for your business!",
};

/** An error with a code the UI can act on: "passcode" | "not_configured" | "offline" | "server" | ... */
export class StorageError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "StorageError";
    this.code = code;
  }
}

function safeGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* private mode or full storage: the app still works, it just asks again */
  }
}

export const passcode = {
  get: () => safeGet(PASSCODE_KEY) || "",
  set: (value) => safeSet(PASSCODE_KEY, value),
  clear: () => safeSet(PASSCODE_KEY, null),
};

async function call(method, body) {
  let response;
  try {
    response = await fetch(API_URL, {
      method,
      cache: "no-store",
      headers: { "Content-Type": "application/json", "X-App-Passcode": passcode.get() },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new StorageError("You seem to be offline. Check your internet connection and try again.", "offline");
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    /* non-JSON error page */
  }

  if (!response.ok) {
    const code = response.status === 401 ? "passcode" : payload?.error || "server";
    throw new StorageError(payload?.message || "Could not reach the database. Please try again.", code);
  }
  return payload;
}

function normalize(db) {
  return {
    products: Array.isArray(db?.products) ? db.products : [],
    customers: Array.isArray(db?.customers) ? db.customers : [],
    invoices: Array.isArray(db?.invoices) ? db.invoices : [],
    settings: { ...DEFAULT_SETTINGS, ...(db?.settings || {}) },
    storage: db?.storage && typeof db.storage.usedBytes === "number" ? db.storage : null,
  };
}

/** Reads what the old version of the app saved in this browser, if anything. */
export function readBrowserData() {
  const raw = safeGet(LOCAL_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function hasRecords(data) {
  return ["products", "customers", "invoices"].some((key) => Array.isArray(data?.[key]) && data[key].length > 0);
}

/** Copies this browser's old data into the database once. Safe to repeat. */
async function copyBrowserDataOnce() {
  if (safeGet(IMPORTED_KEY)) return;
  const local = readBrowserData();
  if (local && (hasRecords(local) || local.settings)) {
    await call("POST", {
      action: "importLocal",
      data: {
        products: local.products || [],
        customers: local.customers || [],
        invoices: local.invoices || [],
        settings: local.settings || null,
      },
    });
  }
  safeSet(IMPORTED_KEY, new Date().toISOString());
}

export const storage = {
  /** Loads the whole database. */
  async load() {
    await copyBrowserDataOnce();
    return normalize(await call("GET"));
  },

  /** Inserts or updates one record in a collection ("products" | "customers" | "invoices"). */
  async upsert(collection, record) {
    const { record: saved } = await call("POST", { action: "upsert", collection, record });
    return saved;
  },

  /** Removes one record from a collection by id. */
  async remove(collection, id) {
    await call("POST", { action: "remove", collection, id });
    return id;
  },

  /** Replaces the whole database (used by backup restore). Input must already be validated. */
  async replaceAll(data) {
    const db = await call("POST", {
      action: "replaceAll",
      data: {
        products: Array.isArray(data.products) ? data.products : [],
        customers: Array.isArray(data.customers) ? data.customers : [],
        invoices: Array.isArray(data.invoices) ? data.invoices : [],
        settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) },
      },
    });
    return normalize(db);
  },

  /** Replaces the business settings. */
  async saveSettings(settings) {
    const { settings: saved } = await call("POST", {
      action: "saveSettings",
      settings: { ...DEFAULT_SETTINGS, ...settings },
    });
    return { ...DEFAULT_SETTINGS, ...saved };
  },
};
