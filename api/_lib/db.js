import { neon } from "@neondatabase/serverless";

/**
 * Connects to Neon over HTTP. The connection string comes from the Vercel
 * environment (the Neon integration sets DATABASE_URL), so it never reaches
 * the browser.
 *
 * Returns a tiny adapter so the data code does not depend on the driver:
 *   query(text, params)        -> rows
 *   transaction([[text, params], ...]) -> array of rows, all-or-nothing
 */
let cached = null;

export function getDb() {
  if (cached) return cached;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) return null;
  const sql = neon(url);
  cached = {
    query: (text, params = []) => sql.query(text, params),
    transaction: (statements) => sql.transaction(statements.map(([text, params = []]) => sql.query(text, params))),
  };
  return cached;
}
