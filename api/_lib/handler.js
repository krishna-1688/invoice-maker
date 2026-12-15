import { createHash, timingSafeEqual } from "node:crypto";
import { BadRequest, importLocal, loadAll, removeRecord, replaceAll, saveSettings, upsertRecord } from "./store.js";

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

/**
 * Builds the /api/db handler.
 * GET  -> the whole database
 * POST -> { action, ... } for each write the app makes
 * Every request must carry the shop passcode (APP_PASSCODE) in X-App-Passcode.
 */
export function makeHandler(getDb, env = process.env) {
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

      if (req.method === "GET") return send(res, 200, await loadAll(db));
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

      switch (body.action) {
        case "upsert":
          return send(res, 200, { record: await upsertRecord(db, body.collection, body.record) });
        case "remove":
          return send(res, 200, { id: await removeRecord(db, body.collection, body.id) });
        case "saveSettings":
          return send(res, 200, { settings: await saveSettings(db, body.settings) });
        case "replaceAll":
          return send(res, 200, await replaceAll(db, body.data));
        case "importLocal":
          return send(res, 200, await importLocal(db, body.data));
        default:
          throw new BadRequest("Unknown action.");
      }
    } catch (error) {
      if (error instanceof BadRequest) return send(res, 400, { error: "bad_request", message: error.message });
      console.error("Database request failed", error);
      return send(res, 500, { error: "server", message: "Could not reach the database. Please try again." });
    }
  };
}
