import { getDb } from "./_lib/db.js";
import { makeHandler } from "./_lib/handler.js";

export default makeHandler(getDb);
