import { createHash, timingSafeEqual } from "node:crypto";
import {
  BadRequest,
  importLocal,
  loadAll,
  removeRecord,
  replaceAll,
  saveSettings,
  storageUsed,
  upsertRecord,
} from "./store.js";

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function sameText(a, b) {
  const hash = (value) => createHash("sha256").update(String(value ?? "")).digest();
  return timingSafeEqual(hash(a), hash(b));
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const MB = 1024 * 1024;

/**
 * Keeps the database inside Neon's free plan (1 GB per project). New entries
 * stop being accepted once saved data reaches STORAGE_STOP_MB (700 MB by
 * default). The rest is left for indexes, Postgres's own files and space not
 * yet reused after deletes. Deleting, settings and restoring always work.
 */
export function storageLimits(env = process.env) {
  const limitBytes = (Number(env.STORAGE_LIMIT_MB) || 1024) * MB;
  const stopBytes = Math.min((Number(env.STORAGE_STOP_MB) || 700) * MB, limitBytes);
  return { limitBytes, stopBytes };
}

const SIZE_CACHE_MS = 60 * 1000;

/**
 * Builds the /api/db handler.
 * GET  -> the whole database
 * POST -> { action, ... } for each write the app makes
 * Every request must carry the shop passcode (APP_PASSCODE) in X-App-Passcode.
 */
export function makeHandler(getDb, env = process.env) {
  const { limitBytes, stopBytes } = storageLimits(env);
  let sizeCache = { bytes: 0, at: 0 };

  async function usedBytes(db, fresh = false) {
    if (fresh || Date.now() - sizeCache.at > SIZE_CACHE_MS) {
      sizeCache = { bytes: await storageUsed(db), at: Date.now() };
    }
    return sizeCache.bytes;
  }

  /** Keeps the cached size honest between checks: count new entries, re-measure after big changes. */
  function noteWrite(action, body) {
    if (action === "upsert") sizeCache.bytes += Buffer.byteLength(JSON.stringify(body.record), "utf8");
    else sizeCache.at = 0;
  }

  return async function handler(req, res) {
    try {
      if (!env.APP_PASSCODE) {
        return send(res, 503, {
          error: "not_configured",
          message: "The app is not set up yet: add APP_PASSCODE in the Vercel project's environment variables.",
        });
      }
      const db = getDb();
      if (!db) {
        return send(res, 503, {
          error: "not_configured",
          message: "The app is not connected to its database yet: add the Neon database to the Vercel project.",
        });
      }
      if (!sameText(req.headers["x-app-passcode"], env.APP_PASSCODE)) {
        await pause(400);
        return send(res, 401, { error: "passcode", message: "That passcode didn't work." });
      }

      if (req.method === "GET") {
        const data = await loadAll(db);
        return send(res, 200, { ...data, storage: { usedBytes: await usedBytes(db, true), limitBytes, stopBytes } });
      }
      if (req.method !== "POST") {
        res.setHeader("Allow", "GET, POST");
        return send(res, 405, { error: "method", message: "Method not allowed." });
      }

      let body = req.body;
      if (typeof body === "string") {
        try {
          body = JSON.parse(body);
        } catch {
          throw new BadRequest("Body must be JSON.");
        }
      }
      body = body || {};

      // Adding or importing entries stops before the free plan's limit. Deleting,
      // editing settings and restoring a backup (which replaces everything) still work.
      if ((body.action === "upsert" || body.action === "importLocal") && (await usedBytes(db)) >= stopBytes) {
        return send(res, 507, {
          error: "storage_full",
          message:
            "Your database is nearly full. Download a backup from Settings, then delete old invoices to make room.",
        });
      }

      let result;
      switch (body.action) {
        case "upsert":
          result = { record: await upsertRecord(db, body.collection, body.record) };
          break;
        case "remove":
          result = { id: await removeRecord(db, body.collection, body.id) };
          break;
        case "saveSettings":
          result = { settings: await saveSettings(db, body.settings) };
          break;
        case "replaceAll":
          result = await replaceAll(db, body.data);
          break;
        case "importLocal":
          result = await importLocal(db, body.data);
          break;
        default:
          throw new BadRequest("Unknown action.");
      }
      noteWrite(body.action, body);
      return send(res, 200, result);
    } catch (error) {
      if (error instanceof BadRequest) return send(res, 400, { error: "bad_request", message: error.message });
      console.error("Database request failed", error);
      return send(res, 500, { error: "server", message: "Could not reach the database. Please try again." });
    }
  };
}
