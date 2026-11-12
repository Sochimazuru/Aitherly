// Developer helper: run read-only inspection queries as the local superuser.
// Usage: node scripts/sql.mjs "select ..." ["select ..."]
import pg from "pg";
import { loadEnv } from "./env.mjs";
const env = loadEnv();
const c = new pg.Client(env.DATABASE_OWNER_URL);
await c.connect();
try {
  await c.query("BEGIN READ ONLY");
  for (const q of process.argv.slice(2)) { const r = await c.query(q); console.table(r.rows); }
} finally { await c.query("ROLLBACK").catch(() => {}); await c.end(); }
